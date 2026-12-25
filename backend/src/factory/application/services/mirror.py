"""Read-only advice from anonymous counts. Model output can never become a Factory command."""

from typing import Annotated, Literal

from pydantic import Field, model_validator

from factory.application.ports.studio import MirrorAdvisor, Model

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
TABLES = {"sheet", "excel", "crm", "invoice", "issue"}
COLUMNS = {
    "code": ("Mã", "Reference"), "subject": ("Chủ đề", "Subject"), "vendor": ("Nhà cung cấp", "Supplier"),
    "date": ("Ngày", "Date"), "amount": ("Số tiền", "Amount"), "owner": ("Người phụ trách", "Owner"),
    "due": ("Hạn xử lý", "Due date"), "status": ("Trạng thái", "Status"), "note": ("Ghi chú", "Notes"),
}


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
    if ("paste" in actions and "copy" in actions[:actions.index("paste")]
            or {"download", "export"}.intersection(actions) and {"upload", "import"}.intersection(actions)):
        choices.append("extract")
    if places & TABLES and {"edit", "create", "paste", "import"}.intersection(actions):
        choices.append("tracker")
    return [*choices, "wait"]


def suggestion(signal, ref, action, lang, reason=None):
    def t(vi, en):
        return vi if lang == "vi" else en

    evidence = {"evidence": [ref], "action": action}
    if action == "wait":
        return dict(**evidence, decision="wait", prompt="",
                    title=t("Cần làm rõ công việc", "Clarify the task"),
                    reason=reason or t("Chưa rõ các lần lặp có cùng mục đích và đầu ra hay không.",
                                       "It is unclear whether the repetitions have the same goal and output."),
                    human=t("Xác định dữ liệu đầu vào và kết quả bạn cần ở mỗi lần làm.",
                            "Identify the input and expected result for each repetition."))

    switch = isinstance(signal, Switch)
    places = set(signal.between) if switch else {s.split(".")[0] for s in signal.steps}
    messages = bool(places & MESSAGING)
    fields = [] if switch else [key for key in signal.fields if key in COLUMNS]
    if "invoice" in places:
        defaults = ["code", "vendor", "amount", "due"]
    else:
        defaults = ["subject" if messages else "code", "owner", "due", "status"]
    keys = list(dict.fromkeys(fields + defaults))[:max(4, len(fields))]
    columns = ", ".join(t(*COLUMNS[key]) for key in keys)
    if action == "tracker":
        title = t("Lập sổ theo dõi hồ sơ", "Track records in a register")
        why = t("Bạn thường cập nhật dữ liệu theo cùng một trình tự. Sổ chung giúp kiểm tra từng hồ sơ.",
                "The same update steps recur. A register can make each entry easier to review.")
        human = t("Bạn nhập và kiểm tra từng dòng trước khi xuất bảng.",
                  "Enter and verify each row before exporting the table.")
        prompt = t(f"Tạo agent quản lý sổ theo dõi nhập tay gồm các cột {columns}. "
                   "Cho phép tìm kiếm, tổng hợp số dòng và xuất CSV sau khi tôi kiểm tra.",
                   f"Create a manual register agent with columns {columns}. "
                   "Include search, a row count and CSV export after my review.")
    else:
        if places & EMAIL:
            title = t("Lập bảng từ email", "Turn emails into a table")
            source = t("email mẫu tôi dán", "sample emails I paste")
        elif messages:
            title = t("Lập bảng từ tin nhắn", "Turn messages into a table")
            source = t("tin nhắn mẫu tôi dán", "sample messages I paste")
        else:
            title = (t("Lập bảng từ hóa đơn", "Extract invoices into a table") if "invoice" in places
                     else t("Trích dữ liệu thành bảng", "Extract records into a table"))
            source = t("văn bản mẫu tôi dán hoặc ảnh PNG, JPEG tôi chọn",
                       "sample text I paste or PNG or JPEG images I provide")
        if switch:
            why = t("Chuyển ứng dụng chưa chứng minh có sao chép. Hãy thử nếu bạn thường đưa nội dung vào bảng.",
                    "Switching apps does not prove a transfer. Try this if you often move content into a table.")
        else:
            why = t("Bạn lặp lại các bước chuyển dữ liệu. Lập bảng từ nguồn đã chọn có thể giảm việc nhập lại.",
                    "Data transfer steps repeat. Extracting a table from a chosen source could reduce retyping.")
        human = t("Bạn chọn nội dung, đối chiếu từng dòng với nguồn và duyệt bảng.",
                  "Supply the content, check each row against the source and approve the table.")
        prompt = t(f"Tạo agent chạy thủ công để trích dữ liệu từ {source} thành bảng gồm các cột {columns}. "
                   "Trích dẫn nguồn cho từng dòng, để trống ô thiếu dữ liệu và chờ tôi duyệt bảng.",
                   f"Build a manual agent to extract {source} into a table with columns {columns}. "
                   "Quote evidence for each row, leave missing cells blank and wait for my approval.")
    return dict(**evidence, decision="create", title=title, reason=reason or why, human=human, prompt=prompt)


def analyze(body: MirrorRequest, advisor: MirrorAdvisor | None):
    signals = {f"P{i}": p for i, p in enumerate(body.patterns, 1)}
    signals.update({f"S{i}": s for i, s in enumerate(body.switches, 1)})
    choices = {ref: options(signal) for ref, signal in signals.items()}
    view = body.model_dump(exclude={"reviewed", "patterns", "switches"})
    view["signals"] = {ref: signal.model_dump() | {"choices": choices[ref]} for ref, signal in signals.items()}
    result = advisor.mirror(view) if advisor and signals else None
    suggestions = []

    def add(ref, action, reason=None):
        item = suggestion(signals[ref], ref, action, body.lang, reason)
        # The same field set in a different order, or an app switch in addition to a
        # browser sequence, should not result in duplicate proposals.
        if not any(item["title"] == prev["title"] for prev in suggestions):
            suggestions.append(item)

    if result:
        model, picks = result
        for pick in picks:
            if not isinstance(pick, dict) or set(pick) != {"ref", "action", "reason"}:
                continue
            ref, action, reason = pick["ref"], pick["action"], pick["reason"]
            if (not isinstance(ref, str) or action not in choices.get(ref, ())
                    or not isinstance(reason, str) or not 1 <= len(reason.strip()) <= 240
                    or not reason.isprintable() or "://" in reason or any(c.isnumeric() or c in "<>@" for c in reason)
                    or any(ref in item["evidence"] for item in suggestions)):
                continue
            add(ref, action, reason.strip())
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
