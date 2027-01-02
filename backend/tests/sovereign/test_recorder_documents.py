"""Offline Recorder document contracts. Every file and provider result here is synthetic."""
from base64 import b64decode, b64encode
from collections import deque
from io import BytesIO
from unittest.mock import AsyncMock
from uuid import uuid4
from zipfile import ZIP_DEFLATED, ZipFile
from reportlab.pdfgen.canvas import Canvas

from fastapi.testclient import TestClient
import httpx
import pytest

from factory.adapters.models import scnet_documents as scnet
from factory.adapters.reference_reader import extract
from factory.application.services.skill_registry import dag_skills
from factory.application.services.studio_dag import compile_plan
from factory.entrypoints import recorder

API = "/api/pa/learn/"
PNG = b"\x89PNG\r\n\x1a\nsynthetic"
BODY = dict(tool="scnet.general", extension="png", data=b64encode(PNG).decode(), confirmed=True)
ASSET = "https://oss.ksai.scnet.cn:58003/llm/result.{}?signature=synthetic"


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("ATOMS_LANGFUSE_ENVIRONMENT", "test-8104")
    monkeypatch.setenv("ATOMS_QA_RELEASE", "b" * 64)
    monkeypatch.setattr(scnet, "configured", lambda _: "test-only")
    monkeypatch.setattr(recorder.learning, "spent", deque())
    monkeypatch.setattr(recorder.learning, "catalog", lambda: {"tables": {}, "skills": {}, "paths": []})
    monkeypatch.setattr(recorder.documents.scnet, "transport", httpx.MockTransport(
        lambda _: pytest.fail("Unexpected provider request")))
    monkeypatch.setattr(recorder.documents.vision, "recognize", AsyncMock(return_value="Sample text"))
    return TestClient(recorder.app, headers={"X-Recorder-Session": str(uuid4())})


def test_document_capabilities_and_scope(client, monkeypatch):
    tools = client.get(API + "document-tools").json()
    assert tools["scnet.general"]["status"] == "configured"
    assert tools["scnet.parse"]["status"] == tools["scnet.convert"]["status"] == "experimental"
    assert tools["vision.ocr"]["requiresConfirmation"] and not tools["local.ocr"]["requiresConfirmation"]
    assert client.get(API + "skills?input_reports=true").json()["execution"]["documents"] == tools
    assert "documentInput" not in dag_skills(False)
    for key in ("ATOMS_QA_RELEASE", "ATOMS_LANGFUSE_ENVIRONMENT"):
        with monkeypatch.context() as scope:
            scope.delenv(key)
            assert client.get(API + "document-tools").json()["scnet.general"]["status"] == "disabled"
            assert client.post(API + "document", json=BODY).status_code == 403
    monkeypatch.setattr(scnet, "configured", lambda _: "")
    assert client.post(API + "document", json=BODY).status_code == 403


@pytest.mark.parametrize("extra", [
    {"confirmed": False}, {"confirmed": 1}, {"tool": "ocr"}, {"url": "https://invalid.example"},
    {"extension": "pdf"}, {"data": "abcd"}, {"data": "###!"}, {"target": "pptx"},
    {"tool": "scnet.convert"}, {"tool": "scnet.convert", "target": "pptx", "extension": "pdf"},
])
def test_no_implicit_consent_url_or_mismatched_format(client, extra):
    response = client.post(API + "document", json=BODY | extra)
    assert response.status_code == 422 and BODY["data"] not in response.text
    recorder.documents.vision.recognize.assert_not_awaited()


def test_vision_only_after_selection(client):
    response = client.post(API + "document", json=BODY | {"tool": "vision.ocr"})
    assert response.json() == {"text": "Sample text", "clipped": False}
    recorder.documents.vision.recognize.assert_awaited_once_with("image/png", PNG)


def test_preserve_blank_edges(client):
    text = "\tCode\t\n\tS1\t"
    assert extract("txt", text.encode())["text"] == text
    recorder.documents.vision.recognize.return_value = text
    result = client.post(API + "document", json=BODY | {"tool": "vision.ocr"})
    assert result.json()["text"] == text


def test_general_ocr_returns_only_visible_text(client, monkeypatch):
    def respond(request):
        assert request.url == scnet.BASE + "ocr/recognize"
        assert request.headers["authorization"] == "Bearer test-only"
        assert b'name="ocrType"\r\n\r\nGENERAL' in request.content
        assert b'filename="sample.png"' in request.content and PNG in request.content
        assert b"file_url" not in request.content
        return httpx.Response(200, json={"code": "0", "data": [{"result": [
            {"status": 200, "elements": {"text": [{"text": "Sample A"}, {"text": "Sample B"}]}}
        ]}]})
    monkeypatch.setattr(recorder.documents.scnet, "transport", httpx.MockTransport(respond))
    response = client.post(API + "document", json=BODY)
    assert response.json() == {"text": "Sample A\nSample B", "clipped": False}
    recorder.documents.vision.recognize.assert_not_awaited()


def office(target, unsafe=False):
    out = BytesIO()
    with ZipFile(out, "w") as archive:
        archive.writestr("[Content_Types].xml", "<Types/>")
        archive.writestr("_rels/.rels", '<r TargetMode="External"/>' if unsafe else "<r/>")
        if target == "pptx":
            archive.writestr("ppt/presentation.xml", "<presentation/>")
        archive.writestr("word/document.xml" if target == "docx" else "ppt/slides/slide1.xml",
                         '<d xmlns="urn:x"><p><t>Sample</t></p><tbl><tr><tc><p><t>A</t></p></tc>'
                         '<tc><p><t>B</t></p></tc></tr></tbl></d>')
    return out.getvalue()


def test_direct_office_preserves_rows_and_blocks_active_results():
    assert extract("docx", office("docx"))["text"] == "Sample\nA | B"
    with pytest.raises(ValueError):
        extract("converted-docx", office("docx", unsafe=True))


def test_conversion_repackages_validated_parts_without_original_archive_data():
    archive = office("docx") + b"extra bytes"
    result = extract("converted-docx", archive)
    rebuilt = b64decode(result["artifact"]["data"])
    assert b"extra bytes" not in rebuilt
    assert extract("docx", rebuilt)["text"] == result["text"]


def test_remote_office_rejects_zip_bombs_and_external_content_before_upload(client):
    out = BytesIO(office("docx"))
    with ZipFile(out, "a", ZIP_DEFLATED) as archive:
        archive.writestr("word/overflow.xml", b" " * (24 << 20))
    for data in [out.getvalue(), office("docx", unsafe=True), office("pptx")]:
        body = BODY | {"tool": "scnet.parse", "extension": "docx", "data": b64encode(data).decode()}
        assert client.post(API + "document", json=body).status_code == 422


@pytest.mark.parametrize("target,operation", [(None, "DOC_PARING"), ("docx", "IMAGE_TO_WORD"),
                                                ("pptx", "IMAGE_TO_PPT"), ("docx", "PDF_TO_WORD")])
def test_async_file_job(client, monkeypatch, target, operation):
    asset = ASSET.format(target or "json")
    calls = []
    path = "doc/convert/task" if target else "ocrdoc/submit"

    def respond(request):
        calls.append(request.method)
        if request.method == "GET":
            assert str(request.url) == asset
            assert "authorization" not in request.headers and "cookie" not in request.headers
            if target:
                return httpx.Response(200, content=office(target))
            return httpx.Response(200, json={"documents": [{"datas": [{"blocks": [
                {"type": "text", "lines": [{"text": "Sample"}]},
                {"type": "table", "html": "<table><tr><td>A</td><td>B</td></tr></table>"},
            ]}]}]})
        if request.url == scnet.BASE + path:
            assert b'name="ocr_type"' in request.content and operation.encode() in request.content
            return httpx.Response(200, json={"code": "0", "data": {
                "output": {"task_status": "pending", "task_id": "task-1"}}})
        assert request.url == scnet.BASE + "ocrdoc/result"
        assert request.content == b'{"task_ids":["task-1"]}'
        return httpx.Response(200, json={"code": "0", "data": [{"output": {
            "task_status": "succeeded", "task_id": "task-1", "results": [asset]}}]})

    monkeypatch.setattr(recorder.documents.scnet, "transport", httpx.MockTransport(respond))
    monkeypatch.setattr(scnet, "POLL_INTERVAL", 0)
    body = BODY | {"tool": "scnet.convert" if target else "scnet.parse", "target": target}
    if operation == "PDF_TO_WORD":
        blocked = body | {"extension": "pdf", "data": b64encode(b"%PDF-synthetic").decode()}
        assert client.post(API + "document", json=blocked).status_code == 422 and not calls
        stream = BytesIO()
        page = Canvas(stream, invariant=True)
        page.drawString(50, 50, "Synthetic purchase order")
        page.save()
        body.update(extension="pdf", data=b64encode(stream.getvalue()).decode())
    response = client.post(API + "document", json=body)
    assert calls == ["POST", "POST", "GET"] and response.status_code == 200
    assert "signature" not in response.text and "Sample" in response.json()["text"]
    if target:
        assert response.json()["artifact"]["extension"] == target
    else:
        assert response.json()["text"] == "Sample\nA | B" and "artifact" not in response.json()


@pytest.mark.parametrize("url", [
    "http://oss.ksai.scnet.cn:58003/llm/result.json?s=1",
    "https://oss.ksai.scnet.cn:58003@localhost/llm/result.json?s=1",
    "https://oss.zzai.scnet.ai.invalid/llm/result.json?s=1",
    "https://oss.zzai.scnet.ai:8080/llm/result.json?s=1",
    "https://oss.zzai.scnet.ai/llm/result.docx?s=1",
])
def test_asset_authority_is_pinned(url):
    with pytest.raises(scnet.RecognitionFailed):
        scnet._asset(url, "json")


@pytest.mark.parametrize("status,task,code", [
    ("running", "task", 504), ("failed", "task", 502), ("succeeded", "other", 502),
])
def test_pending_and_invalid_jobs_do_not_release_assets(client, monkeypatch, status, task, code):
    def respond(request):
        if request.url == scnet.BASE + "ocrdoc/submit":
            data = {"output": {"task_status": "pending", "task_id": "task"}}
        else:
            assert request.url == scnet.BASE + "ocrdoc/result"
            data = [{"output": {"task_id": task, "task_status": status, "results": [ASSET.format("json")]}}]
        return httpx.Response(200, json={"code": "0", "data": data})
    monkeypatch.setattr(recorder.documents.scnet, "transport", httpx.MockTransport(respond))
    monkeypatch.setattr(scnet, "POLL_INTERVAL", 0)
    response = client.post(API + "document", json=BODY | {"tool": "scnet.parse"})
    assert response.status_code == code and "signature" not in response.text


@pytest.mark.parametrize("code", [302, 445, 502])
def test_provider_failure_no_redirect_hosting_or_fallback(client, monkeypatch, code):
    seen = []

    def reject(request):
        seen.append(request.url)
        return httpx.Response(code, headers={"location": "https://invalid.example"}, text="private")

    monkeypatch.setattr(recorder.documents.scnet, "transport", httpx.MockTransport(reject))
    response = client.post(API + "document", json=BODY | {"tool": "scnet.parse"})
    assert response.status_code == 502 and response.json() == {"detail": "DOCUMENT_PROVIDER_ERROR"}
    assert seen == [scnet.BASE + "ocrdoc/submit"]
    recorder.documents.vision.recognize.assert_not_awaited()


def test_document_source_compiles_only_to_reviewed_path():
    keys = ["documentInput", "tableReport", "hitl", "output"]
    steps = [dict(id=k, skill=k, label="", parents=keys[i-1:i] if i else [], parameter="", rules=[])
             for i, k in enumerate(keys)]
    ctx = {"available_skills": dag_skills(True), "library": {}}
    assert compile_plan(steps, ctx)["skills"] == keys[:-1]
    steps[0]["parameter"] = "scnet.parse"
    with pytest.raises(ValueError):
        compile_plan(steps, ctx)
    steps[-1]["parents"] = ["documentInput"]
    steps[0]["parameter"] = ""
    with pytest.raises(ValueError):
        compile_plan(steps, ctx)
