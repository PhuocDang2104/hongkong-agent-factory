import base64
from io import BytesIO
from uuid import uuid4
from zipfile import ZipFile

import pytest
from fastapi.testclient import TestClient

from factory.adapters.reference_reader import extract
from factory.domain.requirements import FIELDS
from factory.entrypoints.recorder import app, assessments, conversation, learning, projects

BASE = "/api/pa/learn/"


def client():
    return TestClient(app, headers={"X-Recorder-Session": str(uuid4())})


def decision(status, quote=""):
    return {"status": status, "detail": "threshold", "quote": quote}


@pytest.fixture
def interview(monkeypatch):
    monkeypatch.setattr(learning, "catalog", lambda: {"tables": {}, "paths": [], "skills": {}})

    def premature(data, invoke):
        return invoke("prepare_query", dict(stage="ready", brief="$request", reply="Done", choices=[]))["reply"]

    monkeypatch.setattr(conversation.model, "reply", premature)
    body = {"message": "Make an incident dashboard", "locale": "en", "thread": str(uuid4()),
            "view": {"page": "assistant", "discovery": True}}
    report = dict(creating=True, brief="$candidate", question="At what threshold?", choices=["Over 15", "Over 20"],
                  decisions={field: decision("user", "Make an incident dashboard") for field in FIELDS})
    monkeypatch.setattr(assessments.model, "assess", lambda *_: report)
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
