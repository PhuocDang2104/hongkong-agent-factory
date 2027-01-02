"""Read-only advice from anonymous counts. Model output can never become a Factory command."""

import re
from collections import OrderedDict
from threading import Lock
from time import monotonic
from typing import Annotated, Literal

from pydantic import Field, model_validator

from factory.application.ports.studio import MirrorAdvisor, Model
from factory.application.services.mirror_copy import (
    COLUMNS, FIELD_NAMES, HUMANS, ITEMS, NAMES, PLACES, REASONS, STEPS, TITLES, alike, fresh, repeats,
)

# Match frontend/mirror/chrome/vocabulary.js. Validate both keys and values at the trust boundary.
SITES = set("mail sheet drive doc issue crm invoice calendar chat assistant design web".split())
APPS = set("excel word powerpoint outlook mailapp zalo teams slack telegram notion code files pdf notes "
           "browser other idle".split())
ACTIONS = set("visit focus navigate search filter open edit create select sort copy paste export download "
              "upload import compose reply send save submit saved error dialog click".split())
FIELDS = set("amount due date vendor code status owner recipient subject attachment note prompt body "
             "cell search filter".split())
Count = Annotated[int, Field(ge=0, le=20000)]
Minutes = Annotated[float, Field(ge=0, le=720)]


class Pattern(Model):
    steps: list[str] = Field(min_length=2, max_length=13)
    count: int = Field(ge=2, le=20000)
    cases: Count
    fields: list[str] = Field(default_factory=list, max_length=16)


class Switch(Model):
    between: list[str] = Field(min_length=2, max_length=2)
    count: int = Field(ge=3, le=60000)


class MirrorRequest(Model):
    lang: Literal["vi", "en"]
    reviewed: bool
    steps: Count
    tabs: Count
    errors: Count
    sites: dict[str, Count] = Field(max_length=len(SITES))
    apps: dict[str, Minutes] = Field(max_length=len(APPS))
    patterns: list[Pattern] = Field(max_length=6)
    switches: list[Switch] = Field(max_length=5)
    # Only varies the wording, and only until the server has its own count for this sign-in.
    turn: int = Field(default=0, ge=0, le=99)

    @model_validator(mode="after")
    def check(self):
        if (not self.reviewed or self.tabs > self.steps or self.errors > self.steps
                or not self.sites.keys() <= SITES or sum(self.sites.values()) != self.steps
                or not self.apps.keys() <= APPS or sum(self.apps.values()) > 721
                or any(round(m, 1) != m for m in self.apps.values())):
            raise ValueError("Invalid session totals")
        for p in self.patterns:
            if (p.cases > p.count or p.count * len(p.steps) > self.steps
                    or not set(p.fields) <= FIELDS or len(set(p.fields)) != len(p.fields)):
                raise ValueError("Invalid repetition")
            for step in p.steps:
                place, _, action = step.partition(".")
                if self.sites.get(place, 0) < p.count or action not in ACTIONS:
                    raise ValueError("Invalid step")
        places = self.sites.keys() | (self.apps.keys() - {"browser", "idle", "other"})
        for s in self.switches:
            if len(set(s.between)) != 2 or not set(s.between) <= places:
                raise ValueError("Invalid switch")
        return self


EMAIL = {"mail", "mailapp", "outlook"}
MESSAGING = EMAIL | {"chat", "zalo", "teams", "slack", "telegram"}
# How a suggestion is told. The model gets three per analysis, and any three analyses in a row use all nine.
VOICES = [
    ("Set the scene: the moment it happens. Put the count in the middle.", "Start with the verb for what they check."),
    ("Ask one short question about the habit, then state the count as a plain fact.", "Start with the thing they pick or look over."),
    ("Start with the count itself, then what it adds up to.", "Start with a condition, such as a row that looks off."),
    ("Start with the two places and what travels between them. No question.", "Start with a time, such as just before it is final."),
    ("Start with what they would no longer do. Mention the count last.", "Start with 'only' (chỉ) and the one decision left to them."),
    ("Start from one field or item it involves and how often it came by.", "Start with that field or item, not with a person."),
    ("Offer to try it on a single item first, then give the count as the reason.", "Start with 'the rest' or 'the last word' (phần còn lại)."),
    ("Contrast the part that needs their judgement with the part that only repeats.", "Start with a negative: nothing leaves, nothing is sent."),
    ("Say it as a passing observation, then what could be different tomorrow.", "Start with how they can change or undo it."),
]
TABLES = {"sheet", "excel", "crm", "invoice", "issue"}


def options(signal: Pattern | Switch) -> list[str]:
    # A switch alone can justify only a conditional experiment with manually supplied input.
    if isinstance(signal, Switch):
        places = set(signal.between)
        if places & {"excel", "sheet"} and places & (MESSAGING | {"pdf", "word", "doc"}):
            return ["extract", "wait"]
        return ["wait"]
    places = {s.split(".")[0] for s in signal.steps}
    actions = [s.split(".")[1] for s in signal.steps]
    choices = []
    moved = ("paste" in actions and "copy" in actions[:actions.index("paste")]
             or {"download", "export"}.intersection(actions) and {"upload", "import"}.intersection(actions))
    # An agent returns a table. Copying into a message or a document is a different job.
    if moved and route(signal)[1] in TABLES | {"web"}:
        choices.append("extract")
    # A register replaces typing. Copying what already exists is not a reason to start one.
    if places & TABLES and ({"edit", "create"}.intersection(actions)
                            or not moved and {"paste", "import"}.intersection(actions)):
        choices.append("tracker")
    # Repeated copying into a table is clear enough to offer. Assistant hides questions, so asking would hide the task.
    return choices if "extract" in choices else [*choices, "wait"]


def job(signal, action) -> str:
    """The kind of work. One session never gets two suggestions for the same kind."""
    if action != "extract":
        return action
    source = route(signal)[0]
    if source in {"sheet", "excel"}:
        return "rows"
    if source == "invoice":
        return "invoice"
    return "email" if source in EMAIL else "messages" if source in MESSAGING else "records"


def route(signal) -> tuple[str, str]:
    """Where the work starts and where it ends up."""
    if isinstance(signal, Switch):
        a, b = signal.between
        return (b, a) if a in {"excel", "sheet"} else (a, b)
    steps = [s.split(".") for s in signal.steps]
    source = next((p for p, act in steps if act in {"copy", "export", "download"}), steps[0][0])
    target = next((p for p, act in steps if act in {"paste", "import", "upload"}), steps[-1][0])
    return source, target


def pattern(text: str) -> str:
    """The wording without its count, to compare and to remember."""
    return re.sub(r"\d+", "{count}", text)


def suggestion(signal, ref, action, lang, said, turn=0, written=None, earlier=()):
    """Friendly text from the model where it passed the checks, otherwise from the fixed copy."""
    pick = 0 if lang == "vi" else 1
    kind = job(signal, action)
    source, target = (PLACES[p][pick] for p in route(signal))
    switch = isinstance(signal, Switch)
    files = not switch and any(s.split(".")[1] in {"export", "download"} for s in signal.steps)
    facts = {
        "count": signal.count, "place": target, "a": source, "b": target,
        "item": ITEMS.get(kind, ITEMS["records"])[pick],
        "move": (("chuyển file", "move files") if files else ("chép dữ liệu", "copy data"))[pick],
        "route": ((f"từ {source} sang {target}", f"from {source} to {target}") if source != target
                  else (f"trong {target}", f"within {target}"))[pick],
    }
    voice = "switch" if switch and action == "extract" else action
    copy = {"title": TITLES[kind], "reason": REASONS[voice], "human": HUMANS[action]}
    item = {"evidence": [ref], "action": action, "decision": "wait" if action == "wait" else "create"}
    for part, candidates in copy.items():
        text = (written or {}).get(part, "")
        before = [past[part] for past in earlier]
        if not text or any(alike(text, old) for old in said[part]) or any(repeats(text, old) for old in before):
            text = fresh([row[pick].format(**facts | {"count": "{count}"}) for row in candidates], said[part], turn, before)
        item[part] = text.replace("{count}", str(signal.count))
    item["prompt"], known = ("", {}) if action == "wait" else brief(signal, action, kind, lang)
    return item | ({"open": known} if known else {})


def brief(signal, action, kind, lang):
    """A complete request for Pip. States what was counted, what to build and what is still unknown.

    Also returns the lines a browser may rewrite with the links, files, sheets, columns and order of steps
    that stay on the person's device, see frontend/src/features/studio/mirror/prompt.ts."""
    vi = lang == "vi"

    def t(a, b):
        return a if vi else b

    pick = 0 if vi else 1
    switch = isinstance(signal, Switch)
    source, target = route(signal)
    src, dst = PLACES[source][pick], PLACES[target][pick]
    item = ITEMS.get(kind, ITEMS["records"])[pick]
    seen = [] if switch else [key for key in signal.fields if key in COLUMNS]
    columns = ", ".join(COLUMNS[key][pick] for key in seen)
    files = not switch and any(code.split(".")[1] in {"export", "download"} for code in signal.steps)
    ask = t("chưa có, hãy hỏi tôi", "not given yet, please ask me")
    step = t("Bước", "Step")

    def numbered(rows):
        return [f"{step} {i}. {row}" for i, row in enumerate(rows, 1)]

    # The server never receives an address, a file name or a column name, so it states only what was counted
    # and lets Pip ask about every line that is still open. A guessed column or file type turns into the wrong agent.
    source_line = t(f"- Nguồn, link hoặc tên file ở {src}: {ask}", f"- Source, link or file name in {src}: {ask}")
    target_line = t(f"- Nơi nhận kết quả, link hoặc tên file ở {dst}: {ask}", f"- Destination, link or file name in {dst}: {ask}")
    rules_line = t(f"- Quy tắc riêng, như lọc dòng, đổi thứ tự cột hay sửa giá trị: {ask}",
                   f"- My own rules, such as filtering rows, reordering columns or changing values: {ask}") if kind == "rows" \
        else t(f"- Quy tắc riêng của tôi: {ask}", f"- My own rules: {ask}")
    links = [t(f"- Các cột cần có: Mirror nhận ra {columns}. Hãy hỏi tôi tên cột thật và còn cột nào nữa.",
               f"- Columns: Mirror recognised {columns}. Ask me for the real column names and any others.") if columns
             else t(f"- Các cột cần có: {ask}", f"- Columns: {ask}"),
             target_line,
             rules_line,
             t("- Link để tôi mở đúng chỗ. Agent chưa tự đọc hay ghi vào link, nên tôi sẽ dán nội dung vào.",
               "- Links are for me to open the right place. The agent cannot read or write them yet, so I will paste the content.")]
    if action == "extract":
        links.insert(0, source_line)

    routine = []
    if switch:
        today = [t(f"Mirror đếm được {signal.count} lần tôi chuyển qua lại giữa {src} và {dst}. "
                   "Mirror không thấy nội dung và chưa biết tôi có chuyển dữ liệu hay không.",
                   f"Mirror counted {signal.count} switches between {src} and {dst}. "
                   "It did not capture the content or confirm that I moved any data."),
                 t("Trước khi tạo agent, hỏi tôi có chuyển dữ liệu không, từ đâu sang đâu và cần giữ những cột nào. "
                   "Chỉ làm theo các bước đề xuất bên dưới nếu tôi xác nhận.",
                   "First ask whether I transfer data, in which direction and which fields I need. "
                   "Use the proposed steps below only after I confirm.")]
    else:
        cases = t(f", trên {signal.cases} hồ sơ khác nhau", f" across {signal.cases} different records") if signal.cases > 1 else ""
        what = t("chuyển file", "move files") if files else t("chép dữ liệu", "copy data")
        way = t(f"từ {src} sang {dst}", f"from {src} to {dst}") if source != target else t(f"trong {dst}", f"within {dst}")
        today = [t(f"Mirror đếm được {signal.count} lần tôi {what} {way} trong một ca{cases}.",
                   f"Mirror counted {signal.count} times that I {what} {way} in one session{cases}.") if action == "extract"
                 else t(f"Mirror đếm được chuỗi này lặp lại {signal.count} lần trong một ca{cases}.",
                        f"Mirror counted this sequence {signal.count} times in one session{cases}.")]
        for i, code in enumerate(signal.steps, 1):
            place, act = code.split(".")
            routine.append(t(f"{step} {i}. Ở {PLACES[place][0]}, tôi {STEPS[act][0]}.",
                             f"{step} {i}. In {PLACES[place][1]}, I {STEPS[act][1]}."))
        today += routine
        # Every spreadsheet step touches a cell, so that alone says nothing.
        if named := [key for key in signal.fields if key != "cell"]:
            touched = ", ".join(FIELD_NAMES[key][pick] for key in named)
            today.append(t(f"Loại ô tôi chạm tới: {touched}.", f"Kinds of field I touched: {touched}."))
        today.append(t("Nhật ký ghi thao tác, không ghi nội dung tôi nhập hay sao chép. "
                       "Hãy hỏi tôi về phần còn thiếu trước khi tạo agent.",
                       "The log records actions, not the values I typed or copied. "
                       "Ask me to confirm any missing details before building the agent."))

    if action == "extract":
        work = numbered([
            t("Khi tôi bấm Run, cho tôi chọn file vừa tải về. Nhận file TXT, CSV, PNG hoặc JPEG.",
              "When I press Run, let me choose the file I downloaded. Accept TXT, CSV, PNG or JPEG.") if files
            else t(f"Khi tôi bấm Run, hiện ô để tôi dán {item} đã chép từ {src}.",
                   f"When I press Run, show a box where I paste the {item} I copied from {src}."),
            t("Cho tôi xem và sửa phần chữ vừa nhận, tối đa 6.000 ký tự, trước khi xử lý.",
              "Let me review and correct the received text, up to 6,000 characters, before it is processed."),
            t("Giữ nguyên từng dòng và thứ tự như phần tôi dán. Chỉ lọc hoặc sửa theo quy tắc tôi đã nêu.",
              "Keep every row and its order as pasted. Filter or change values only by the rules I gave.") if kind == "rows"
            else t("Tách thành từng dòng theo thứ tự trong nguồn.", "Split it into rows in source order.") if kind == "records"
            else t(f"Tách thành từng dòng, mỗi {item} một dòng, theo thứ tự trong nguồn.",
                   f"Split the {item} into rows, one row each, in source order."),
            t("Điền đúng các cột tôi đã xác nhận, theo thứ tự ở nơi nhận. Giữ nguyên chữ, số và định dạng như trong nguồn.",
              "Fill only the columns I confirmed, in the order of the destination. Keep words, numbers and formats exactly as in the source."),
            t("Ô nào nguồn không nói tới thì để trống, không đoán.",
              "Leave a cell blank when the source does not mention it. Do not guess."),
            t("Ghi kèm mỗi dòng phần gốc đã dùng để điền.", "Attach the original text used for each row."),
            t("Dừng lại chờ tôi đối chiếu bảng với phần gốc rồi duyệt.",
              "Stop and wait for me to compare the table with the original text and approve it."),
            t(f"Sau khi tôi duyệt, giữ bảng trong kết quả của lần chạy. Tôi tự chuyển sang {dst}.",
              f"After my approval, keep the table in the run result. I will move it to {dst} myself."),
        ])
        result = [t("Một bảng có đúng các cột tôi đã xác nhận, tối đa 20 dòng mỗi lần chạy.",
                    "One table with exactly the columns I confirmed, up to 20 rows per run."),
                  t("Một đoạn tóm tắt ngắn, có nhắc phần còn thiếu.", "A short summary that mentions what is missing.")]
        fail = [t("Nội dung trống hoặc không đọc được thì báo rõ, không tạo dòng nào.",
                  "If the content is empty or unreadable, say so and create no rows."),
                t("Thấy sai thì tôi không duyệt, sửa phần chữ ở Bước 2 rồi chạy lại.",
                  "If something is wrong I will not approve it. I will correct the text from Step 2 and run again.")]
    else:
        work = numbered([
            t("Tạo sổ nhập tay với đúng các cột tôi đã xác nhận.", "Create a manual register with exactly the columns I confirmed."),
            t("Cho tôi thêm, sửa và lưu từng dòng.", "Let me add, edit and save each row."),
            t("Cho tìm kiếm trong sổ.", "Let me search the register."),
            t("Khi tôi bấm Run, đếm số dòng và số dòng theo từng trạng thái.", "When I press Run, count the rows and the rows in each status.")
            if "status" in seen else t("Khi tôi bấm Run, đếm số dòng trong sổ.", "When I press Run, count the rows in the register."),
            t("Dừng lại chờ tôi xem trước khi coi là xong.", "Stop for my review before calling it done."),
            t(f"Cho xuất CSV để tôi đưa vào {dst}.", f"Let me export CSV to bring into {dst}."),
        ])
        result = [t("Một sổ có đúng các cột tôi đã xác nhận, kèm số dòng.", "One register with exactly the columns I confirmed and its row count.")]
        fail = [t("Dòng thiếu thông tin vẫn được lưu, phần thiếu để trống cho tôi bổ sung.",
                  "Save rows with missing details and leave the gaps for me to fill.")]
    sections = [
        (t("THAO TÁC MIRROR GHI NHẬN", "WHAT MIRROR RECORDED"), today),
        (t("NGUỒN, NƠI NHẬN VÀ QUY TẮC", "SOURCE, DESTINATION AND RULES"), links),
        (t("CÁC BƯỚC ĐỀ XUẤT CHO AGENT", "PROPOSED STEPS FOR THE AGENT"), work),
        (t("KẾT QUẢ CẦN CÓ", "EXPECTED RESULT"), result),
        (t("KHI CÓ VẤN ĐỀ", "WHEN SOMETHING IS OFF"), fail),
    ]
    text = t(f"Tạo agent “{NAMES[kind][0]}”.", f"Build an agent called “{NAMES[kind][1]}”.")
    for heading, rows in sections:
        text += f"\n\n{heading}\n" + "\n".join(rows)
    # Switching between two applications says nothing about which file was open.
    if switch:
        return text, {}
    known = {"routine": "\n".join(routine), "columns": links[action == "extract"], "target": target_line, "rules": rules_line}
    if action == "extract":
        known |= {"source": source_line, "fill": work[3], "hand": work[7]} | ({} if files else {"take": work[0]})
    return text, known


LIMITS = {"title": 60, "reason": 240, "human": 160}


def written(pick: dict) -> dict | None:
    """Accept friendly text only if it carries no figure, link, code or markup of its own."""
    parts = {}
    for key, limit in LIMITS.items():
        text = pick[key]
        if not isinstance(text, str):
            return None
        text = text.strip()
        plain = text.replace("{count}", "")
        if (not 1 <= len(text) <= limit or not text.isprintable() or "://" in text
                or any(c.isnumeric() or c in "<>@{}`*_#|" for c in plain)):
            return None
        parts[key] = text
    return parts


class Wording:
    """What each sign-in read in its last few analyses, so reloading the page does not bring the same lines back.

    Holds only our own sentences with the counts taken out. They stay in this process and expire."""

    def __init__(self, hours=12, analyses=3, people=256):
        self.seconds, self.analyses, self.people = hours * 3600, analyses, people
        self.lock, self.records = Lock(), OrderedDict()

    def analyze(self, key: str, body: MirrorRequest, advisor: MirrorAdvisor | None):
        now = monotonic()
        with self.lock:
            while self.records and next(iter(self.records.values()))[0] <= now:
                self.records.popitem(last=False)
            _, turn, read = self.records.get(key, (0, body.turn, []))
        result = analyze(body.model_copy(update={"turn": turn}), advisor, [item for past in read for item in past])
        if new := [{part: pattern(item[part]) for part in LIMITS} for item in result["suggestions"]]:
            with self.lock:
                self.records.pop(key, None)
                self.records[key] = now + self.seconds, turn + 1, [new, *read][:self.analyses]
                while len(self.records) > self.people:
                    self.records.popitem(last=False)
        return result


def analyze(body: MirrorRequest, advisor: MirrorAdvisor | None, earlier: list[dict] = ()):
    """`earlier` holds the wording of recent analyses, newest first."""
    signals = {f"P{i}": p for i, p in enumerate(body.patterns, 1)}
    signals.update({f"S{i}": s for i, s in enumerate(body.switches, 1)})
    choices = {ref: options(signal) for ref, signal in signals.items()}
    turn = body.turn
    view = body.model_dump(exclude={"reviewed", "patterns", "switches", "turn"})
    # Nine voices, three at a time. After all nine they are dealt to the suggestions in another order.
    voices = [VOICES[turn % 3 * 3 + (i + turn // 3) % 3] for i in range(3)]
    view["voices"] = [{"reason": reason, "human": human} for reason, human in voices]
    if earlier:
        view["earlier"] = list(earlier)
    view["signals"] = {ref: signal.model_dump() | {"choices": choices[ref]} for ref, signal in signals.items()}
    result = advisor.mirror(view) if advisor and signals else None
    suggestions, jobs = [], set()
    said = {key: [] for key in LIMITS}

    def add(ref, action, text=None):
        # The same field set in a different order, or an app switch in addition to a
        # browser sequence, should not result in duplicate proposals.
        kind = job(signals[ref], action)
        if kind in jobs:
            return
        jobs.add(kind)
        item = suggestion(signals[ref], ref, action, body.lang, said, turn + len(suggestions), text, earlier)
        for key in LIMITS:
            said[key].append(pattern(item[key]))
        suggestions.append(item)

    if result:
        model, picks = result
        for pick in picks:
            if not isinstance(pick, dict) or set(pick) != {"ref", "action", *LIMITS}:
                continue
            ref, action, text = pick["ref"], pick["action"], written(pick)
            if isinstance(ref, str) and action == "wait" and "extract" in choices.get(ref, ()) and "wait" not in choices[ref]:
                # The model's words ask a question here. Offer the task in ours.
                action, text = "extract", {}
            if (not isinstance(ref, str) or action not in choices.get(ref, ()) or text is None
                    or any(ref in item["evidence"] for item in suggestions)):
                continue
            add(ref, action, text)
            if len(suggestions) == 3:
                break
        if suggestions:
            return {"source": "ai", "model": model, "suggestions": suggestions}

    # Prefer repeated browser workflows over app switching. Avoid offering the same draft twice.
    for ref in sorted(signals, key=lambda key: choices[key][0] == "wait"):
        add(ref, choices[ref][0])
        if len(suggestions) == 3:
            break
    return {"source": "rules", "model": None, "suggestions": suggestions}
