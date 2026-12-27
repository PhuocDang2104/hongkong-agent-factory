import base64
import json
from collections import deque
from io import BytesIO
from uuid import uuid4
from zipfile import ZipFile

import pytest
from fastapi.testclient import TestClient

from factory.adapters.models import workflow_assistant
from factory.adapters.reference_reader import extract
from factory.domain.requirements import FIELDS
from factory.entrypoints.recorder import app, assessments, conversation, learning, projects

BASE = "/api/pa/learn/"


def client():
    return TestClient(app, headers={"X-Recorder-Session": str(uuid4())})


def decision(status, quote=""):
    return {"status": status, "detail": "threshold", "quote": quote}


@pytest.fixture
def interview(monkeypatch, neutral_review):
    # The application is a module singleton. Each synthetic interview has its own request budget.
    monkeypatch.setattr(learning, "spent", deque())
    monkeypatch.setattr(learning, "catalog", lambda: {"tables": {}, "paths": [], "skills": {}})

    def premature(data, invoke):
        return invoke("prepare_query", dict(stage="ready", brief="$request", reply="Done", choices=[]))["reply"]

    monkeypatch.setattr(conversation.model, "reply", premature)
    body = {"message": "Make an incident dashboard", "locale": "en", "thread": str(uuid4()),
            "view": {"page": "assistant", "discovery": True}}
    report = dict(creating=True, brief="$candidate", question="At what threshold?", choices=["Over 15", "Over 20"],
                  decisions={field: decision("user", "Make an incident dashboard") for field in FIELDS})
    monkeypatch.setattr(assessments.model, "assess", lambda *_: report)

    def planner(payload, timeout):
        name = payload["tools"][0]["name"]
        args = {"verdict": "pass", "issues": [], "question": ""}
        if name == "build_project":
            brief = json.loads(payload["input"])["brief"]
            keys = ["textInput", "tableReport", "output"] if "paste" in brief else ["operation", "output"]
            args = dict(title="Updates", fields=[{"type": "text", "name": "SKU"}], layout="Table",
                        goal="Report", reply="Review", lang="en", steps=[
                            dict(id=k, skill=k, label="", parents=[keys[i - 1]] if i else [], parameter="", rules=[])
                            for i, k in enumerate(keys)])
        return dict(status="completed", output=[dict(type="function_call", name=name, arguments=json.dumps(args))])
    monkeypatch.setattr(workflow_assistant, "_response", planner)
    return client(), body, report


@pytest.mark.parametrize("invalid", [decision("missing"), decision("conflict"), decision("assumed"),
                                    decision("irrelevant"), decision("user", "fake quote"),
                                    decision("file", "unseen"), decision("app", "not available")])
def test_independent_check_overrides_ready_and_blocks_factory(interview, invalid, monkeypatch):
    browser, body, report = interview
    report["decisions"]["logic"] = invalid
    monkeypatch.setattr(projects, "_start", lambda *_: pytest.fail("unexpected Factory request"))
    result = browser.post(BASE + "chat", json=body).json()
    assert result["discovery"] == {"stage": "clarify", "brief": "", "choices": report["choices"]}
    assert result["assessment"]["blockers"] == ["logic"]
    assert "id" not in result["assessment"]
    proposal = dict(brief=body["message"], language="en")
    assert browser.post(BASE + "project/preview", json=proposal).status_code == 422
    assert browser.post(BASE + "project/preview", json=proposal | {"assessment": str(uuid4())}).status_code == 409


def test_brief_keeps_only_links_the_person_wrote(interview, monkeypatch):
    browser, body, report = interview
    link = "https://docs.google.com/spreadsheets/d/1SourceFile/edit"
    body = body | {"message": f"Make an incident dashboard. Source: “Orders”, sheet “In”, {link}."}
    report["question"], report["choices"] = "", []
    result = browser.post(BASE + "chat", json=body).json()
    assert result["discovery"]["stage"] == "ready" and link in result["discovery"]["brief"]
    seen = []

    def invent(data, invoke):
        for other in ["https://evil.example/x", link + "/copy", "HTTPS://evil.example"]:
            seen.append(invoke("prepare_query", dict(stage="ready", brief="Read " + other, reply="Done", choices=[])))
        return invoke("prepare_query", dict(stage="ready", brief=f"Open {link}, then copy.", reply="Done", choices=[]))["reply"]

    monkeypatch.setattr(conversation.model, "reply", invent)
    report["brief"] = "Read https://evil.example/x"
    assert client().post(BASE + "chat", json=body).status_code >= 400
    assert seen == [{"error": "PRIVATE_BRIEF"}] * 3


def test_brief_keeps_the_whole_link_and_no_model_reads_its_tail(interview, monkeypatch):
    browser, body, report = interview
    word = "https://contoso.sharepoint.com/:x:/r/sites/Finance/_layouts/15/Doc.aspx"
    tail = "?sourcedoc=%7B12345678-90AB-4CDE-8F01-23456789ABCD%7D&file=Theo_doi.xlsx&action=default"
    book = "https://docs.google.com/spreadsheets/d/1TargetFile/edit"
    source, target = word + tail, book + "#gid=1874509233"
    message = (f"Make an incident dashboard. Read {source}, then {book}?authkey=AbCdEf123#gid=0. "
               f"Fill {target}. Call 0912 345 678.")
    seen, planner = [], workflow_assistant._response

    def answer(data, invoke):
        seen.append(json.dumps(data))
        # The two sheets of one workbook are still told apart.
        brief = f"Read {word}, then {book}.\nFill {book}~2. Call [masked]"
        assert "PRIVATE_BRIEF" in str(invoke("prepare_query", dict(stage="ready", brief=brief, reply="Done", choices=[])))
        brief = brief.replace(" Call [masked]", "")
        return invoke("prepare_query", dict(stage="ready", brief=brief, reply=f"Is {book}~2 right?", choices=[]))["reply"]

    monkeypatch.setattr(conversation.model, "reply", answer)
    monkeypatch.setattr(assessments.model, "assess", lambda data, proposed: seen.append(json.dumps([data, proposed])) or report)
    monkeypatch.setattr(workflow_assistant, "_response",
                        lambda payload, timeout: seen.append(json.dumps(payload)) or planner(payload, timeout))
    report["question"], report["choices"] = "", []
    result = browser.post(BASE + "chat", json=body | {"message": message}).json()
    brief = result["discovery"]["brief"]
    assert brief == f"Read {source}, then {book}#gid=0.\nFill {target}."
    request = dict(brief=brief, language="en", assessment=result["assessment"]["id"])
    # Nobody may swap in another sheet after the check.
    assert browser.post(BASE + "project/preview",
                        json=request | {"brief": brief.replace("1874509233", "5")}).status_code == 409
    offer = browser.post(BASE + "project/preview", json=request)
    assert offer.status_code == 200, offer.text
    built = browser.post(BASE + "project", json=dict(brief=brief, language="en", project=str(uuid4()),
                                                     ticket=offer.json()["ticket"]))
    assert built.status_code == 200, built.text
    # A follow-up sends the approved brief back as history.
    history = [dict(user=message, assistant=result["reply"], discovery=dict(stage="ready", brief=brief, choices=[]))]
    again = browser.post(BASE + "chat", json=body | {"message": "Make an incident dashboard", "history": history}).json()
    assert again["discovery"]["brief"] == brief
    assert len(seen) >= 5
    for text in seen:
        for part in ["sourcedoc", "12345678", "Theo_doi", "gid", "1874509233", "authkey", "AbCdEf123", "345 678"]:
            assert part not in text, part


@pytest.mark.parametrize("source,expected", [("user", "ready"), ("app", "clarify")])
def test_recheck_only_repairs_exact_evidence(interview, monkeypatch, source, expected):
    browser, body, report = interview
    report["question"], report["choices"] = "", []
    report["decisions"]["output"] = decision("user", "show a dashboard")
    calls = []

    def check(data, proposal):
        calls.append(data)
        if len(calls) == 1:
            return report
        assert set(data["unmatched_citations"]) == {"output"}
        decisions = report["decisions"] | {"output": decision(source, "incident dashboard")}
        return report | {"brief": "untrusted replacement", "decisions": decisions}

    monkeypatch.setattr(assessments.model, "assess", check)
    result = browser.post(BASE + "chat", json=body).json()
    assert len(calls) == 2 and result["discovery"]["stage"] == expected
    assert result["discovery"]["brief"] == (body["message"] if expected == "ready" else "")


def test_evidence_scoped_and_revoked_on_conflict(interview, monkeypatch):
    browser, body, report = interview
    report["decisions"]["logic"] = decision("file", "above 15 min")
    body["references"] = [{"name": "example.csv", "text": "Only above 15 min. secret: xxx@sample.net"}]
    result = browser.post(BASE + "chat", json=body).json()
    assert result["assessment"]["blockers"] == []
    token = result["assessment"]["id"]
    assert "xxx@sample.net" not in str(assessments.records[token])
    request = dict(brief=body["message"], language="en", assessment=token)
    monkeypatch.setattr(projects, "_start", lambda *_: pytest.fail("stale or forged assessment"))
    assert client().post(BASE + "project/preview", json=request).status_code == 409
    for part in ({"language": "vi"}, {"input_reports": True}, {"brief": "Edited"}):
        assert browser.post(BASE + "project/preview", json=request | part).status_code == 409
    report["decisions"]["logic"] = decision("conflict")
    assert browser.post(BASE + "chat", json=body).json()["assessment"]["blockers"] == ["logic"]
    assert browser.post(BASE + "project/preview", json=request).status_code == 409
    assert token not in assessments.records


def test_no_assessment_for_file_qa(interview, monkeypatch):
    browser, body, report = interview
    def reply(data, _):
        assert "[masked]" in data["references"][0]["text"]
        return "Rules"
    monkeypatch.setattr(conversation.model, "reply", reply)
    monkeypatch.setattr(assessments.model, "assess", lambda *_: pytest.fail("Unexpected assessor"))
    body["references"] = [{"name": "notes.txt", "text": "test@example.com"}]
    assert "assessment" not in browser.post(BASE + "chat", json=body).json()
    assert browser.post(BASE + "chat", json=body | {"view": {"page": "workspace"}}).status_code == 422
    assert browser.post(BASE + "chat", json=body | {"references": body["references"] * 6}).status_code == 422


@pytest.mark.parametrize("reports", [False, True])
def test_factory_scopes_external_suggestions_before_any_preview(interview, reports, monkeypatch):
    browser, body, report = interview
    body.update(input_reports=reports, message="Monitor Zalo and update a real Excel file")
    report.update(feasibility={"constraint": "live_access", "columns": ["Item", "Owner"]},
                  choices=["Write automatically", "Save to Excel"], question="Approve the write?")
    report["decisions"] = {key: decision("user", "Monitor Zalo") for key in FIELDS}
    monkeypatch.setattr(projects, "_start", lambda *_: pytest.fail("unexpected preview"))
    response = browser.post(BASE + "chat", json=body).json()
    offer = response["discovery"]
    assert response["assessment"]["recorder"] and "Skill Recorder" in response["reply"]
    assert offer["stage"] == "clarify" and not offer["brief"] and "id" not in response["assessment"]
    assert "automatically" not in str(offer) and "Excel" not in str(offer)
    assert any("Paste" in c for c in offer["choices"]) is reports
    assert "manual" in offer["choices"][-2]
    assert browser.get(BASE + "skills", params={"input_reports": reports}).json()["modes"] == (
        ["register", "text", "image"] if reports else ["register"])
    body["history"] = [dict(user=body["message"], assistant=response["reply"], discovery=offer)]
    body["message"] = offer["choices"][-1]
    monkeypatch.setattr(assessments.model, "assess", lambda *_: pytest.fail("pause should not call a model"))
    paused = browser.post(BASE + "chat", json=body).json()
    assert not paused["discovery"] and not paused["tools"] and "pause" in paused["reply"]


@pytest.mark.parametrize("browser,interaction,expected", [
    ("unknown", "form", "setup"), ("connected", "form", "direct"), ("recorded", "form", "review"),
    ("busy", "form", "blocked"), ("recorded", "cross_page", "direct"), ("connected", "observe", "screen"),
    ("busy", "cross_page", "blocked"), ("connected", "cross_page", "direct"), ("unknown", "cross_page", "setup"),
    ("recorded", "restricted", "blocked"),
])
def test_browser_routing_is_by_effect_and_availability_only(interview, browser, interaction, expected, monkeypatch):
    client, body, report = interview
    report["feasibility"] = {"interaction": interaction}
    monkeypatch.setattr(workflow_assistant, "_response", lambda *_: pytest.fail("unexpected workflow"))
    answer = client.post(BASE + "chat", json=body | {"browser": browser}).json()
    assert answer["assessment"]["recorder"] == expected
    assert answer["discovery"] == {"stage": "clarify", "brief": "", "choices": []}
    assert answer["assessment"]["blockers"] and "id" not in answer["assessment"]


def test_browser_state_does_not_override_a_native_skill_or_grant_access(interview):
    client, body, report = interview
    for invalid in ("queued", {"origin": "example", "value": "private"}):
        assert client.post(BASE + "chat", json=body | {"browser": invalid}).status_code == 422
    answer = client.post(BASE + "chat", json=body | {"browser": "recorded"}).json()
    assert answer["discovery"]["stage"] == "ready" and "recorder" not in answer["assessment"]
    assert answer["assessment"]["id"]


def test_choice_requires_the_actual_compilable_path(interview, monkeypatch):
    from factory.application.services import feasibility

    browser, body, report = interview
    report["feasibility"] = {"constraint": "live_access", "columns": ["SKU"]}
    original = feasibility.compile_plan

    def reject_text(steps, context):
        if steps[0]["skill"] == "textInput":
            raise ValueError("unavailable")
        return original(steps, context)

    monkeypatch.setattr(feasibility, "compile_plan", reject_text)
    answer = browser.post(BASE + "chat", json=body | {"input_reports": True}).json()
    assert not any("Paste" in c for c in answer["discovery"]["choices"])
    assert "manual" in answer["discovery"]["choices"][0]


def test_selected_offer_recompiles_the_same_plan_without_a_second_architect_call(interview, monkeypatch):
    browser, body, report = interview
    report["feasibility"] = {"constraint": "live_access", "columns": ["SKU"]}
    answer = browser.post(BASE + "chat", json=body).json()
    body["history"] = [dict(user=body["message"], assistant=answer["reply"], discovery=answer["discovery"])]
    body["message"] = answer["discovery"]["choices"][0]
    report.pop("feasibility")
    monkeypatch.setattr(workflow_assistant, "_response", lambda *_: pytest.fail("replanned the checked choice"))
    ready = browser.post(BASE + "chat", json=body).json()
    brief = ready["discovery"]["brief"]
    assert "SKU" in brief
    preview = browser.post(BASE + "project/preview", json=dict(
        brief=brief, language="en", assessment=ready["assessment"]["id"])).json()
    assert preview["planning"]["prechecked"] and preview["trace"]["phase"] == "PROPOSE"
    assert preview["ticket"] == preview["trace"]["job"]


def test_checked_choice_scoped_to_thread_and_mode(interview, monkeypatch):
    browser, body, report = interview
    report["feasibility"] = {"constraint": "live_access", "columns": ["SKU"]}
    body["input_reports"] = True
    answer = browser.post(BASE + "chat", json=body).json()
    body["history"] = [dict(user=body["message"], assistant=answer["reply"], discovery=answer["discovery"])]
    body["message"] = answer["discovery"]["choices"][0]
    seen = []

    def observe(data, invoke):
        seen.append(data.get("selected_scope"))
        return "Not building"

    monkeypatch.setattr(conversation.model, "reply", observe)
    for changed in ({"input_reports": False}, {"thread": str(uuid4())},
                    {"references": [{"name": "x.txt", "text": "other"}]}, {}):
        browser.post(BASE + "chat", json=body | changed).raise_for_status()
    assert seen[:3] == [None] * 3 and "SKU" in seen[3] and "paste" in seen[3]


@pytest.mark.parametrize("allowed", [True, False])
def test_custom_alternative_uses_real_planner_and_critic_without_job(interview, allowed, monkeypatch):
    from factory.sovereign import builder

    browser, body, report = interview
    report["feasibility"] = {"constraint": "unavailable", "alternative": "Show the sample RSS feed"}
    calls = []

    def respond(payload, timeout):
        name = payload["tools"][0]["name"]
        calls.append(name)
        if name == "review_project":
            args = dict(verdict="pass" if allowed else "clarify", issues=[], question="Which data?")
        else:
            args = dict(title="Feed", fields=[{"name": "Text", "type": "text"}], layout="Table", lang="en",
                        goal="Show the feed", reply="Check", steps=[
                            dict(id=k, skill=k, label="", parents=parents, parameter="", rules=[])
                            for k, parents in [("rss", []), ("output", ["rss"])]])
        return dict(status="completed", output=[dict(type="function_call", name=name, arguments=json.dumps(args))])

    monkeypatch.setattr(workflow_assistant, "_response", respond)
    monkeypatch.setattr(builder, "build_graph", lambda **kw: pytest.fail("probe started an assembly job"))
    answer = browser.post(BASE + "chat", json=body).json()
    assert calls == ["build_project", "review_project"]
    assert bool(answer["discovery"]["choices"]) is allowed
    assert ("sample RSS" in answer["reply"]) is allowed
    assert "id" not in answer["assessment"]



OFFER = {"language": "en", "brief": "Make a register of sample stock. Ask me for the columns first.",
         "description": "A register for sample stock"}


def offer(browser, monkeypatch, *, device=None, **audit):
    monkeypatch.setattr(assessments.model, "audit",
                        lambda _: dict(intent="request", interaction="none", saved_slot=0) | audit)
    response = browser.post(BASE + "recommendation", json=OFFER | ({"device": device} if device else {}))
    assert response.status_code == 200, response.text
    return response.json()


@pytest.mark.parametrize("audit,reason,ask", [
    ({"intent": "restricted"}, "unsafe", False), ({"interaction": "restricted"}, "unsafe", False),
    ({"intent": "claim"}, "mismatch", False), ({"intent": "dialogue"}, "mismatch", False),
    ({"intent": "reuse"}, "mismatch", False), ({"interaction": "observe"}, "teach", True),
    ({"interaction": "cross_page"}, "extension", True), ({"interaction": "form"}, "extension", True),
    # Unsafe wins over anything Pip could still ask about.
    ({"intent": "restricted", "interaction": "observe"}, "unsafe", False),
    ({"interaction": "restricted", "continuous": True}, "unsafe", False),
    ({"intent": "claim", "continuous": True}, "mismatch", False),
    ({"interaction": "cross_page", "continuous": True}, "continuous", True)])
def test_offer_screen_withholds_unsafe_work_and_leaves_open_questions_to_pip(interview, monkeypatch, audit, reason, ask):
    browser, *_ = interview
    monkeypatch.setattr(projects, "_start", lambda *_, **kw: pytest.fail("planned a refused offer"))
    assert offer(browser, monkeypatch, **audit) == {"supported": False, "ask": ask, "reason": reason}


def test_recurring_goal_with_extension_is_only_a_discussion_and_does_not_pin_a_one_off_plan(interview, monkeypatch):
    browser, body, _ = interview
    device = {"protocol": 2, "recordings": []}
    monkeypatch.setattr(projects, "_start", lambda *_, **kw: pytest.fail("turned a recurring goal into one edit"))
    result = offer(browser, monkeypatch, device=device, interaction="cross_page", continuous=True)
    assert result == {"supported": False, "ask": True, "reason": "continuous"}
    seen = {}
    monkeypatch.setattr(projects.pip, "invoke", lambda _, context: seen.update(context) or {"result": {}})
    browser.post(BASE + "chat", json=body | {"message": OFFER["brief"], "device": device, "browser": "connected"})
    assert seen["suggestion"] is None


@pytest.mark.parametrize("review,reason", [
    ({"verdict": "clarify", "question": "Which columns?"}, "details"),
    ({"verdict": "revise", "issues": ["Add the missing column"]}, "unverified")])
def test_offer_with_open_details_still_shows_but_is_never_treated_as_checked(interview, monkeypatch, review, reason):
    browser, body, _ = interview
    ready, calls = workflow_assistant._response, []

    def respond(payload, timeout):
        name = payload["tools"][0]["name"]
        calls.append(name)
        if name != "review_project":
            return ready(payload, timeout)
        args = {"issues": [], "question": ""} | review
        return dict(status="completed", output=[dict(type="function_call", name=name, arguments=json.dumps(args))])

    monkeypatch.setattr(workflow_assistant, "_response", respond)
    assert offer(browser, monkeypatch) == {"supported": False, "ask": True, "reason": reason}
    assert len(calls) == (2 if reason == "details" else 4)
    assert not projects.recommendations or all(key[0] != browser.headers["X-Recorder-Session"]
                                               for key in projects.recommendations)
    # The same request in chat goes through a new assessment and has nothing to skip.
    seen = {}
    monkeypatch.setattr(projects.pip, "invoke", lambda _, context: seen.update(context) or {"result": {}})
    browser.post(BASE + "chat", json=body | {"message": OFFER["brief"]})
    assert seen["suggestion"] is None


def test_offer_that_needs_a_new_skill_waits_for_approval(interview, monkeypatch):
    browser, *_ = interview
    monkeypatch.setattr(projects, "_start", lambda *_, **kw: {"checked_plan": {"contract": {}}})
    assert offer(browser, monkeypatch) == {"supported": False, "ask": True, "reason": "skill"}


def archive(entries):
    out = BytesIO()
    with ZipFile(out, "w") as z:
        for name, value in entries.items():
            z.writestr(name, value)
    return out.getvalue()


def test_xlsx_sparse_columns_shared_strings_and_selection():
    data = archive({"xl/workbook.xml": '<book xmlns:r="urn:r"><sheet name="Rules" r:id="r1"/></book>',
                    "xl/_rels/workbook.xml.rels": '<rels><rel Id="r1" Target="/xl/worksheets/sheet2.xml"/></rels>',
                    "xl/sharedStrings.xml": '<sst xmlns="urn:x"><si><t>threshold</t></si></sst>',
                    "xl/worksheets/sheet2.xml": '<x><sheetData><row><c r="A1" t="s"><v>0</v></c>'
                    '<c r="C1"><v>17</v></c></row><row hidden="1"><c><v>no</v></c></row></sheetData></x>'})
    assert extract("xlsx", data)["text"] == "[Sheet Rules]\nA1: threshold | C1: 17"


@pytest.mark.parametrize("kind,raw", [("csv", b"code,value\nA,12"), ("txt", b"hello"), ("md", b"# Heading"),
                                       ("tsv", b"a\tb"), ("json", b'{"a":1}'),
                                       ("docx", archive({"word/document.xml": '<d xmlns="urn:x"><p><t>info</t></p></d>'})),
                                       ("pptx", archive({"ppt/slides/slide1.xml": '<d xmlns="urn:x"><p><t>rule</t></p></d>'}))])
def test_read_reference(kind, raw, monkeypatch):
    monkeypatch.setattr(learning, "catalog", lambda: {"tables": {}})
    result = client().post(BASE + "attachment", json={"name": f"file.{kind}", "data": base64.b64encode(raw).decode()})
    assert result.status_code == 200 and result.json()["text"] and not result.json()["clipped"]


@pytest.mark.parametrize("name,raw", [("bad.pdf", b"hello"), ("bad.docx", b"not a zip"),
                                     ("a.exe", b"hello"), ("../test.txt", b"abc"), ("bad.json", b"{"),
                                     ("b.txt", b"\x00"), ("m.docx", archive({"word/vbaProject.bin": "macro"}))])
def test_reject_reference(name, raw):
    response = client().post(BASE + "attachment", json={"name": name, "data": base64.b64encode(raw).decode()})
    assert response.status_code == 422
    assert response.json() == {"detail": "INVALID_INPUT"}


def test_third_attachment_waits_for_a_reader(monkeypatch):
    from concurrent.futures import ThreadPoolExecutor
    from threading import BoundedSemaphore, Event

    from factory.adapters import references

    waiting = Event()

    class Readers(BoundedSemaphore):
        def acquire(self, *args, **kwargs):
            waiting.set()
            return super().acquire(*args, **kwargs)

    readers = Readers(2)
    with readers, readers, ThreadPoolExecutor(max_workers=1) as pool:
        waiting.clear()
        monkeypatch.setattr(references, "slots", readers)
        third = pool.submit(references.read_reference, "rules.csv", "YSxi")
        assert waiting.wait(2)
        readers.release()
        try:
            assert third.result(timeout=8)["text"] == "[1] a | b"
        finally:
            readers.acquire()


def test_show_truncation():
    assert extract("md", b"a" * 60001) == {"text": "a" * 60000, "clipped": True}
