"""Synthetic Mirror reports. No local browsing data, provider keys or external requests."""

import json
import re
from itertools import permutations

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from factory.adapters.models import workflow_assistant as model
from factory.application.ports.studio import Expired
from factory.application.services.mirror import LIMITS, MirrorRequest, Pattern, Wording, analyze, options
from factory.application.services.mirror_copy import COLUMNS, WORN, alike, repeats
from factory.application.services.workflow_assistant import BRIEF, Question
from factory.domain.conversation import MESSAGE
from factory.entrypoints.atomix import app

USER = "an.tm@acb.example"
URL = "/api/v1/studio/mirror"
PATTERN = {"steps": ["chat.copy", "sheet.paste", "sheet.save"], "count": 3, "cases": 2}
SWITCH = {"between": ["excel", "zalo"], "count": 8}
REPORT = dict(lang="vi", reviewed=True, steps=12, tabs=3, errors=0, sites={"chat": 4, "sheet": 8},
              apps={"excel": 13.2, "zalo": 4, "idle": 1.1}, patterns=[PATTERN], switches=[SWITCH])
PICK = dict(ref="P1", action="extract", title="Gom việc giao trong chat về một bảng",
            reason="Sáng nay bạn chép từ chat sang bảng tính {count} lần, khá đều tay.",
            human="Bạn chọn đoạn chat và duyệt bảng.")
FILLED = PICK["reason"].replace("{count}", "3")


def reply(*picks):
    message = {"type": "output_text", "text": json.dumps({"picks": picks})}
    return {"status": "completed", "output": [{"content": [message]}]}


def test_opt_in_analysis_is_authenticated_and_does_not_read_workspace(monkeypatch):
    class Session:
        def issue(self, username, sandbox):
            assert username == USER
            return "session"

        def authenticate(self, username, token):
            if username != USER or token != "session":
                raise Expired()

    calls = []

    def respond(payload):
        calls.append(payload)
        assert not payload["store"] and "tools" not in payload
        assert payload["model"] == model.ROUTES["product_business"]
        assert payload["text"]["format"]["strict"]
        view = json.loads(payload["input"])
        assert set(view) == {"lang", "steps", "tabs", "errors", "sites", "apps", "signals", "voices"}
        assert len({voice["reason"] for voice in view["voices"]}) == 3
        assert view["signals"]["P1"]["fields"] == []
        assert view["signals"]["S1"] == SWITCH | {"choices": ["extract", "wait"]}
        return reply(PICK)

    monkeypatch.setattr(model, "_response", respond)
    monkeypatch.setattr(app.state, "studio", Session(), raising=False)
    monkeypatch.setattr(app.state, "advisor", model.WorkflowAdvisor(), raising=False)
    c = TestClient(app, base_url="https://testserver", headers={"X-Atoms-Account": USER})
    assert c.post(URL, json=REPORT).status_code == 403
    c.headers["X-Atoms-Client"] = "studio"
    assert c.post(URL, json=REPORT).status_code == 401
    assert c.post(URL, json=REPORT, headers={"Cookie": "__Host-atoms-procurement=expired"}).status_code == 401
    login = c.post("/api/v1/studio/login", json={"username": USER, "password": "atoms-demo"})
    assert login.is_success
    assert c.post(URL, json=REPORT, headers={"Sec-Fetch-Site": "cross-site"}).status_code == 403
    for extra in [dict(reviewed=False), dict(recent=["chat.copy"]), dict(started=1), dict(url="hidden")]:
        response = c.post(URL, json=REPORT | extra)
        assert response.status_code == 422 and "hidden" not in response.text
    assert not calls
    result = c.post(URL, json=REPORT)
    assert result.headers["cache-control"] == "no-store"
    data = result.json()
    assert len(calls) == 1 and data["source"] == "ai" and data["model"] == calls[0]["model"]
    item, = data["suggestions"]
    assert item["action"] == PICK["action"]
    assert item["decision"] == "create" and item["evidence"] == ["P1"] and item["reason"] == FILLED
    assert item["title"] == PICK["title"] and item["human"] == PICK["human"] and "tôi dán" in item["prompt"]


@pytest.mark.parametrize("patch", [
    dict(reviewed=1), dict(steps=20001), dict(sites={"chat": 4, "sheet": 7}),
    dict(sites={"chat": 4, "sheet": 7, "customer.test": 1}), dict(tabs=13), dict(errors=-1),
    dict(apps={"excel": float("nan")}), dict(apps={"excel": float("inf")}), dict(apps={"excel": 2.54}),
    dict(apps={"excel": "3"}), dict(apps={"excel": 721}), dict(apps={"excel": 400, "zalo": 400}),
    dict(apps={"excel": 12, "zalo": 4, "custom": 2}), dict(patterns=[PATTERN]*7), dict(switches=[SWITCH]*6),
    dict(switches=[dict(SWITCH, between=["excel", "excel"])]),
    dict(switches=[dict(SWITCH, between=["excel", "teams"])]), dict(switches=[dict(SWITCH, count=2)]),
    *[dict(patterns=[PATTERN | bad]) for bad in [
        dict(fields=["amount", "private"]), dict(fields=["owner", "owner"]), dict(steps=["chat.copy", "x"]),
        dict(steps=["chat.copy", "sheet.paste.raw"]), dict(cases=4), dict(count=1), dict(count=9000),
        dict(count=True), dict(case="identifier"), dict(recent=["chat.copy"]),
    ]],
])
def test_allowlisted_counts_only(patch):
    with pytest.raises(ValidationError):
        MirrorRequest.model_validate(REPORT | patch)


def test_model_cannot_invent_evidence_numbers_or_commands(monkeypatch):
    advisor = model.WorkflowAdvisor()
    invalid = [dict(PICK, ref="P8"), dict(PICK, reason="Saved 10 minutes"), dict(PICK, prompt="send"),
               dict(PICK, action="approve"), dict(PICK, ref="S1", action="tracker"), dict(PICK, reason="   "),
               dict(PICK, title="Dùng `chat.copy`"), dict(PICK, human="Mở https://a.example"), dict(PICK, title=None),
               dict(PICK, reason="Bạn làm {times} lần"), dict(PICK, title="x" * 61), dict(ref="P1", action="extract")]
    report = MirrorRequest(**REPORT)
    for pick in invalid:
        monkeypatch.setattr(model, "_response", lambda payload: reply(pick))
        assert analyze(report, advisor) == analyze(report, None)
    monkeypatch.setattr(model, "_response", lambda payload: reply(invalid[0], PICK, PICK))
    assert len(analyze(report, advisor)["suggestions"]) == 1
    monkeypatch.setattr(model, "_response", lambda payload: reply(dict(PICK, ref="S1", action="wait")))
    item, = analyze(report, advisor)["suggestions"]
    assert item["decision"] == "wait" and not item["prompt"]


def test_offline_fallback_and_module_only_session(monkeypatch):
    def offline(payload):
        raise model.httpx.ConnectError("offline")

    monkeypatch.setattr(model, "_response", offline)
    advisor = model.WorkflowAdvisor()
    report = MirrorRequest(lang="en", reviewed=True, steps=0, tabs=0, errors=0, sites={},
                           apps={"excel": 15.0, "zalo": 2.4}, patterns=[], switches=[SWITCH])
    for _ in range(4):
        result = analyze(report, advisor)
        assert result["source"] == "rules" and result["model"] is None
        item, = result["suggestions"]
        assert item["evidence"] == ["S1"] and "cannot" in item["reason"] and "paste" in item["prompt"]
    monkeypatch.setattr(model, "_response", lambda payload: pytest.fail("No model call for empty evidence"))
    report.switches.clear()
    assert analyze(report, advisor)["suggestions"] == []


def test_routine_and_field_types_ground_the_reviewed_brief():
    update = dict(PATTERN, steps=["sheet.open", "sheet.edit", "sheet.save"], fields=["vendor", "amount"])
    report = MirrorRequest(**dict(REPORT, patterns=[update], switches=[]))
    item, = analyze(report, None)["suggestions"]
    assert item["action"] == "tracker"
    assert "Nhà cung cấp, Số tiền" in item["prompt"] and "sổ nhập tay" in item["prompt"]
    weak = dict(PATTERN, steps=["chat.open", "chat.reply"])
    report = MirrorRequest(**dict(REPORT, patterns=[weak], switches=[]))
    item, = analyze(report, None)["suggestions"]
    assert item["decision"] == "wait" and not item["prompt"]


def test_merge_redundant_switch_and_web_proposals(monkeypatch):
    report = MirrorRequest(**dict(REPORT, patterns=[dict(PATTERN, fields=["status", "due"])]))
    monkeypatch.setattr(model, "_response", lambda payload: reply(PICK, dict(PICK, ref="S1")))
    for advisor in [model.WorkflowAdvisor(), None]:
        item, = analyze(report, advisor)["suggestions"]
        assert item["evidence"] == ["P1"] and "Trạng thái" in item["prompt"]


def spoken(result, key):
    return [item[key] for item in result["suggestions"]]


def test_repeated_model_phrasing_is_replaced(monkeypatch):
    invoice = dict(steps=["invoice.copy", "sheet.paste"], count=4, cases=0, fields=["amount"])
    report = MirrorRequest(**dict(REPORT, steps=20, sites={"chat": 4, "sheet": 12, "invoice": 4}, patterns=[PATTERN, invoice]))
    echo = dict(PICK, ref="P2", title="Gom hóa đơn về một bảng",
                reason="Sáng nay bạn chép từ hóa đơn sang bảng tính {count} lần, khá đều tay.")
    monkeypatch.setattr(model, "_response", lambda payload: reply(PICK, echo))
    first, second = (result := analyze(report, model.WorkflowAdvisor()))["suggestions"]
    assert result["source"] == "ai" and first["reason"] == FILLED
    assert second["evidence"] == ["P2"] and "4" in second["reason"] and "hóa đơn" in second["reason"]
    for key in LIMITS:
        assert not alike(first[key], second[key])
    varied = dict(echo, title="Nhập hóa đơn khỏi gõ tay", human="Số tiền thì bạn nhìn lại giúp mình.",
                  reason="Có hóa đơn nào mới là lại phải mở bảng ra gõ, đúng không?")
    monkeypatch.setattr(model, "_response", lambda payload: reply(PICK, varied))
    assert analyze(report, model.WorkflowAdvisor())["suggestions"][1]["reason"] == varied["reason"]


def test_any_three_analyses_in_a_row_use_all_nine_voices():
    views = []

    class Advisor:
        def mirror(self, view):
            views.append(view["voices"])

    # The browser wraps after 98. The session grows in between, which must not matter.
    for i, turn in enumerate([*range(90, 99), *range(9)]):
        extra = dict(steps=12 + 2 * i, sites={"chat": 4, "sheet": 8 + 2 * i})
        analyze(MirrorRequest(**REPORT | extra | dict(turn=turn)), Advisor())
    trios = [[voice["reason"] for voice in trio] for trio in views]
    for i in range(len(trios) - 2):
        assert len({voice for trio in trios[i:i + 3] for voice in trio}) == 9, i
    # The task that ranks first hears each voice once before any comes back.
    assert len({trio[0] for trio in trios[:9]}) == 9


def test_reloading_the_page_does_not_bring_the_same_lines_back(monkeypatch):
    """Three rounds on production repeated a title, a question and the closing words after each reload."""
    views = []

    def respond(payload):
        views.append(json.loads(payload["input"]))
        return reply(PICK)

    monkeypatch.setattr(model, "_response", respond)
    wording, advisor = Wording(), model.WorkflowAdvisor()
    # A reloaded page starts from a random turn. Here it even lands on the same one.
    rounds = [wording.analyze("me", MirrorRequest(**REPORT | dict(turn=7)), advisor) for _ in range(4)]
    assert rounds[0]["suggestions"][0]["reason"] == FILLED
    for key in LIMITS:
        lines = [spoken(result, key)[0] for result in rounds]
        assert not any(repeats(a, b) for a, b in permutations(lines, 2)), lines
    assert "earlier" not in views[0]
    assert [len(view["earlier"]) for view in views[1:]] == [1, 2, 3]
    assert views[1]["earlier"] == [{key: PICK[key] for key in LIMITS}]
    assert not re.search(r"\d", json.dumps(views[3]["earlier"], ensure_ascii=False))
    starts = [view["voices"][0]["reason"] for view in views]
    assert len(set(starts)) == 4

    # Someone else on the same demo account starts clean.
    wording.analyze("another sign-in", MirrorRequest(**REPORT), advisor)
    assert "earlier" not in views[-1]


@pytest.mark.parametrize("lang", ["vi", "en"])
def test_fixed_copy_reads_differently_for_three_reloads(lang):
    """Without a model the same three tasks still get new lines each time, and none of the worn phrases."""
    kinds = {"chat.copy": "chat", "invoice.copy": "invoice", "web.search": "web", "sheet.copy": "sheet", "crm.edit": "crm"}
    for trio in permutations(kinds, 3):
        patterns = [dict(steps=[step, "web.open" if step == "web.search" else step.replace(".copy", ".save") if step == "crm.edit"
                                else "sheet.paste"], count=5 + i, cases=0) for i, step in enumerate(trio)]
        sites = {kinds[step]: 200 for step in trio} | {"sheet": 200, "web": 200}
        body = MirrorRequest(lang=lang, reviewed=True, steps=sum(sites.values()), tabs=3, errors=0, sites=sites, apps={},
                             patterns=patterns, switches=[], turn=5)
        wording = Wording()
        rounds = [wording.analyze("me", body, None)["suggestions"] for _ in range(3)]
        for key in LIMITS:
            lines = [re.sub(r"\d+", "", item[key]) for result in rounds for item in result]
            assert len(set(lines)) == len(lines), (trio, lines)
            assert not any(phrase in line.casefold() for phrase in WORN for line in lines)


def test_wording_memory_is_small_and_expires(monkeypatch):
    from factory.application.services import mirror

    now = [0.0]
    monkeypatch.setattr(mirror, "monotonic", lambda: now[0])
    wording = Wording(hours=1, analyses=2, people=3)
    for key in "abcd":
        for _ in range(4):
            wording.analyze(key, MirrorRequest(**REPORT), None)
    assert list(wording.records) == ["b", "c", "d"]
    assert all(len(read) == 2 for _, _, read in wording.records.values())
    now[0] = 3601
    wording.analyze("e", MirrorRequest(**REPORT), None)
    assert list(wording.records) == ["e"]
    empty = MirrorRequest(**REPORT | dict(patterns=[], switches=[]))
    assert wording.analyze("f", empty, None)["suggestions"] == [] and "f" not in wording.records


@pytest.mark.parametrize("one,two,same", [
    ("Dòng nào lệch thì bạn sửa, quyết định vẫn thuộc về bạn.", "Chọn đoạn chat xong, phần chốt vẫn thuộc về bạn.", True),
    ("Lúc chốt bảng, bạn vẫn xem từng dòng.", "Trước khi lưu thì bạn vẫn so lại với bản gốc.", True),
    ("Bạn hay lấy trạng thái từ chat à?", "Bạn mở Zalo rồi quay lại Excel suốt sáng nay.", False),
    ("Gom thông tin hóa đơn vào bảng tính", "Gom thông tin hóa đơn vào bảng tính", True),
])
def test_what_counts_as_the_same_line_on_another_day(one, two, same):
    assert repeats(one, two) is repeats(two, one) is same


@pytest.mark.parametrize("lang", ["vi", "en"])
def test_fixed_copy_never_echoes_and_changes_between_analyses(lang):
    kinds = [["mail.copy", "sheet.paste"], ["chat.copy", "crm.paste", "crm.save"], ["invoice.copy", "sheet.paste"],
             ["drive.download", "crm.upload"], ["sheet.copy", "sheet.paste"], ["sheet.open", "sheet.edit"],
             ["issue.search", "issue.create"], ["web.search", "web.open"]]
    sites = {place: 400 for place in ["mail", "chat", "sheet", "crm", "invoice", "drive", "issue", "web"]}
    for trio in permutations(kinds, 3):
        patterns = [dict(steps=steps, count=5 + i, cases=0) for i, steps in enumerate(trio)]
        seen = set()
        for turn in range(3):
            result = analyze(MirrorRequest(**dict(REPORT, lang=lang, steps=3200, sites=sites, patterns=patterns, turn=turn)), None)
            for key, limit in LIMITS.items():
                lines = spoken(result, key)
                assert all(len(line) <= limit and "{" not in line for line in lines)
                assert not any(alike(a, b) for a, b in permutations(lines, 2)), lines
            seen.add(result["suggestions"][0]["reason"])
        assert len(seen) > 1


def test_brief_lists_every_step_and_marks_what_is_unknown():
    report = MirrorRequest(**dict(REPORT, patterns=[dict(PATTERN, fields=["status", "owner"])]))
    item = analyze(report, None)["suggestions"][0]
    text = item["prompt"]
    for part in ["đếm được 3 lần tôi chép dữ liệu từ chat sang bảng tính", "trên 2 hồ sơ", "Bước 1. Ở chat, tôi", "Bước 2. Ở bảng tính, tôi dán", "Bước 3. Ở bảng tính, tôi lưu",
                 "Loại ô tôi chạm tới: trạng thái, người phụ trách.", "Mirror nhận ra Trạng thái, Người phụ trách. Hãy hỏi tôi",
                 "chờ tôi", "Agent chưa tự đọc hay ghi vào link"]:
        assert part in text, part
    assert text.count("chưa có, hãy hỏi tôi") == 3
    assert "Nguồn, link hoặc tên file ở chat" in text and "link hoặc tên file ở bảng tính" in text
    switch = analyze(MirrorRequest(**dict(REPORT, patterns=[])), None)["suggestions"][0]
    assert "tên file ở Zalo" in switch["prompt"] and "tên file ở Excel" in switch["prompt"]
    assert "Mirror không thấy nội dung" in switch["prompt"]
    assert "từ đâu sang đâu" in switch["prompt"]
    assert "THAO TÁC MIRROR GHI NHẬN" in text and "CÁC BƯỚC ĐỀ XUẤT CHO AGENT" in text
    en = analyze(MirrorRequest(**dict(REPORT, patterns=[], lang="en")), None)["suggestions"][0]["prompt"]
    assert "8 switches" in en and "in which direction" in en and "only after I confirm" in en
    waiting = analyze(MirrorRequest(**dict(REPORT, patterns=[], switches=[dict(between=["excel", "code"], count=4)],
                                           apps={"excel": 4.0, "code": 3.0})), None)["suggestions"][0]
    assert waiting["decision"] == "wait" and waiting["prompt"] == ""


@pytest.mark.parametrize("lang", ["vi", "en"])
@pytest.mark.parametrize("steps", [["sheet.copy", "sheet.paste"], ["chat.copy", "sheet.paste"], ["web.copy", "sheet.paste"],
                                   ["sheet.open", "sheet.edit"]])
def test_brief_never_invents_a_column_or_an_input(lang, steps):
    """A tester copied text between two sheets and was offered images, a records table and four made-up columns."""
    pick = 0 if lang == "vi" else 1
    totals = dict(steps=40, sites={"sheet": 20, "chat": 10, "web": 10}, switches=[], lang=lang)
    for fields in [[], ["amount"]]:
        report = MirrorRequest(**REPORT | totals | dict(patterns=[dict(steps=steps, count=6, cases=0, fields=fields)]))
        item, = analyze(report, None)["suggestions"]
        assert item["decision"] == "create"
        said = " ".join(item[key] for key in ["title", "reason", "human", "prompt"])
        named = {key for key, names in COLUMNS.items() if re.search(rf"\b{names[pick]}\b", said)}
        assert named == set(fields), said
        for word in ["ảnh", "PNG", "CSV", "hồ sơ"] if steps[-1] == "sheet.paste" and lang == "vi" else ["PNG", "image"]:
            assert word not in said, said


def test_suggestion_matches_the_work_that_was_repeated():
    def offered(*steps):
        report = MirrorRequest(**REPORT | dict(steps=60, sites={"sheet": 20, "mail": 20, "crm": 20}, switches=[],
                                               patterns=[dict(steps=[*steps], count=5, cases=0)]))
        return analyze(report, None)["suggestions"][0]
    rows = offered("sheet.copy", "sheet.paste")
    assert "bảng tính" in rows["title"] and "đổi thứ tự cột" in rows["prompt"] and "Giữ nguyên từng dòng" in rows["prompt"]
    # Copying from the CRM into an email does not produce a table, so ask instead of offering one.
    assert offered("crm.copy", "mail.paste")["decision"] == "wait"
    assert options(Pattern(steps=["sheet.copy", "sheet.paste"], count=5, cases=0)) == ["extract"]
    assert "PNG hoặc JPEG" in offered("mail.download", "sheet.import")["prompt"]


@pytest.mark.parametrize("lang", ["vi", "en"])
def test_open_lines_let_the_browser_add_links_without_sending_them_here(lang):
    item, = analyze(MirrorRequest(**REPORT | dict(lang=lang)), None)["suggestions"]
    assert set(item["open"]) == {"routine", "source", "target", "columns", "rules", "take", "fill", "hand"}
    ask = {"vi": ": chưa có, hãy hỏi tôi", "en": ": not given yet, please ask me"}[lang]
    for key, line in item["open"].items():
        assert item["prompt"].count(line) == 1, line
        assert key not in {"source", "target"} or line.endswith(ask) and line.count(": ") == 1
    for private in [dict(places=[{"link": "https://a.example"}]), dict(context={"moves": []})]:
        with pytest.raises(ValueError):
            MirrorRequest(**REPORT | private)
    # Two applications in front say nothing about the open file. A deferred task has no prompt at all.
    switch = MirrorRequest(lang=lang, reviewed=True, steps=0, tabs=0, errors=0, sites={}, apps={"excel": 15.0, "zalo": 2.4},
                           patterns=[], switches=[SWITCH])
    assert all("open" not in each for each in analyze(switch, None)["suggestions"])


@pytest.mark.parametrize("lang", ["vi", "en"])
def test_copying_messages_into_a_table_is_offered_even_when_the_model_only_asks(lang):
    class Advisor:
        def mirror(self, view):
            assert view["signals"]["P1"]["choices"] == ["extract"]
            return "test-model", [dict(PICK, action="wait", title="Xem lại việc này", reason="Bạn có đang ghi trạng thái không?")]
    result = analyze(MirrorRequest(**REPORT | dict(lang=lang)), Advisor())
    item, = result["suggestions"]
    assert result["source"] == "ai" and (item["action"], item["decision"], item["evidence"]) == ("extract", "create", ["P1"])
    assert item["prompt"] and "3" in item["reason"] and "Xem lại" not in item["title"] and "ghi trạng thái" not in item["reason"]


@pytest.mark.parametrize("lang", ["vi", "en"])
def test_longest_brief_leaves_room_for_links_in_the_prompt_box(lang):
    assert MESSAGE == BRIEF
    fields = ["code", "subject", "vendor", "date", "amount", "owner", "due", "status", "note"]
    for steps in [["invoice.copy", *["invoice.navigate"] * 11, "invoice.paste"], ["invoice.edit", *["invoice.navigate"] * 12]]:
        pattern = dict(steps=steps, count=12, cases=9, fields=fields)
        report = MirrorRequest(**dict(REPORT, lang=lang, steps=400, sites={"invoice": 400}, patterns=[pattern], switches=[]))
        item, = analyze(report, None)["suggestions"]
        assert item["prompt"] and len(item["prompt"]) <= MESSAGE - 1000, len(item["prompt"])


@pytest.mark.parametrize("mode", ["discover", "ask", "scope"])
def test_query_supports_reviewed_brief_and_edits_up_to_same_limit(mode):
    assert BRIEF == 16_000
    body = dict(desk="new", lang="vi", prompt="x" * BRIEF, mode=mode)
    assert Question(**body).prompt == body["prompt"]
    with pytest.raises(ValidationError):
        Question(**dict(body, prompt="x" * (BRIEF + 1)))


def test_later_turns_still_see_the_whole_opening_brief():
    from factory.application.services.discovery import discovery_context

    brief = "Bước 1. " + "a" * 3000 + " HẾT"
    rows = [("You", brief), ("Query", "b" * 3000), ("You", "c" * 3000)]
    session = dict(messages=[dict(role=role, text=text) for role, text in rows], versions=[], skills=[])
    view = discovery_context(Question(desk="new", mode="discover", prompt="Sửa Bước 1", lang="vi"),
                             "procurement", {"session:new": session})
    assert [len(row["message"]) for row in view["recent_conversation"]] == [len(brief), 1200, 1200]
