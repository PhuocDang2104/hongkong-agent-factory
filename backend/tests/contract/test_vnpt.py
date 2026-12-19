"""Synthetic, network-free contract checks for the optional VNPT AI process."""

import asyncio
import json

import httpx
import pytest

from factory.adapters.models.vnpt import SmartReader, SmartVoice
from factory.adapters.models.smartbot import SmartBot
from factory.bootstrap import smartbot_classifier, vnpt_recognizers
from factory.entrypoints.vnpt import MAX_SIZE, create_gateway

GATEWAY = "synthetic" * 4
WAV = b"RIFF\x04\x00\x00\x00WAVE"
PDF = b"%PDF-1.4\n"


def request(app, service="capabilities", content=None, media_type="audio/wav", key=GATEWAY):
    async def send():
        async with httpx.AsyncClient(
            base_url="http://test/api/vnpt/",
            headers={"X-VNPT-Gateway": key, "Content-Type": media_type},
            transport=httpx.ASGITransport(app=app),
        ) as client:
            if content is None:
                return await client.get(service)
            return await client.post(service, content=content)

    return asyncio.run(send())


def success(**result):
    return httpx.Response(200, json={"message": "IDG-00000000", "object": result})


def test_intent_bridge_is_opt_in_and_private(monkeypatch, tmp_path):
    path = tmp_path / "token"
    path.write_text(GATEWAY)
    monkeypatch.setenv("APP_MODE", "test")
    monkeypatch.setenv("AI_REGION", "gcp")
    monkeypatch.setenv("AI_APPROVED", "true")
    monkeypatch.setenv("ATOMS_SMARTBOT_TOKEN_FILE", str(path))
    for url in ("http://bot.internal/", "https://example.org", "https://bot.internal@example.org"):
        monkeypatch.setenv("ATOMS_SMARTBOT_BRIDGE", url)
        assert smartbot_classifier() is None
    monkeypatch.setenv("ATOMS_SMARTBOT_BRIDGE", "https://bot.internal/classify")
    assert smartbot_classifier() is not None
    monkeypatch.setenv("AI_APPROVED", "false")
    assert smartbot_classifier() is None


@pytest.mark.parametrize("value, status", [
    ({"intent": "skills"}, 200),
    ({"intent": "skills", "reply": "send this"}, 502),
    ({"intent": "execute"}, 502),
])
def test_smartbot_receives_one_question_and_can_only_return_a_label(value, status):
    def classify(req):
        assert req.headers["Authorization"] == "Bearer " + GATEWAY
        assert "X-VNPT-Gateway" not in req.headers
        assert json.loads(req.content) == {"text": "Where are skills?"}
        return httpx.Response(200, json=value)

    bridge = SmartBot("https://bot.internal/classify", GATEWAY, httpx.MockTransport(classify))
    app = create_gateway({}, GATEWAY, 1, bridge)
    assert request(app).json()["smartbot"]
    assert request(app, "intent", b'{"text":"hello","history":[]}', "application/json").status_code == 422
    data = b'{"text":"Where are skills?"}'
    assert request(app, "intent", data, "application/json", "bad").status_code == 403
    result = request(app, "intent", data, "application/json")
    assert result.status_code == status
    if status == 200:
        assert result.json() == {"intent": "skills"}
    assert request(app, "intent", data, "application/json").status_code == 429
    assert not request(app).json()["smartbot"]


def test_service_selection_requires_private_region_approval_and_separate_files(monkeypatch, tmp_path):
    monkeypatch.setenv("APP_MODE", "test")
    monkeypatch.setenv("AI_REGION", "vnpt-vn")
    monkeypatch.setenv("AI_APPROVED", "false")
    monkeypatch.delenv("VNPT_OCR_TEXT_PATH", raising=False)
    for service in ("STT", "OCR"):
        for field in ("TOKEN_ID", "TOKEN_KEY", "ACCESS_TOKEN"):
            path = tmp_path / f"{service}-{field}"
            path.write_text(f"synthetic-{service}-{field}")
            monkeypatch.setenv(f"VNPT_{service}_{field}_FILE", str(path))
    assert not vnpt_recognizers()
    monkeypatch.setenv("AI_APPROVED", "true")
    assert set(vnpt_recognizers()) == {"stt"}
    monkeypatch.setenv("VNPT_OCR_TEXT_PATH", "pages.lines")
    providers = vnpt_recognizers()
    assert providers["stt"].headers["Authorization"] == "Bearer synthetic-STT-ACCESS_TOKEN"
    assert providers["ocr"].headers["Token-key"] == "synthetic-OCR-TOKEN_KEY"
    monkeypatch.setenv("AI_REGION", "gcp")
    assert set(vnpt_recognizers()) == {"ocr", "stt"}
    monkeypatch.delenv("VNPT_STT_TOKEN_ID_FILE")
    assert set(vnpt_recognizers()) == {"ocr"}
    monkeypatch.setenv("AI_REGION", "other")
    assert not vnpt_recognizers()
    monkeypatch.setenv("AI_REGION", "vnpt-vn")
    monkeypatch.setenv("APP_MODE", "staging")
    assert not vnpt_recognizers()


def test_disabled_service_and_gateway_credentials():
    assert request(create_gateway({}, "", 1), key="").status_code == 503
    app = create_gateway({}, GATEWAY, 1)
    assert request(app, key="wrong").status_code == 403
    assert request(app).json() == {"stt": False, "ocr": False}
    assert request(app, "stt", WAV).status_code == 503
    assert request(app, "ocr", PDF, "application/pdf").status_code == 503


def test_stt_validates_before_charge_and_returns_only_the_transcript():
    def respond(req):
        assert str(req.url) == "https://api.idg.vnpt.vn/stt-service/v3/standard"
        assert req.method == "POST" and req.content == WAV
        assert req.headers["content-type"] == "audio/wav"
        assert req.headers["save-log"] == "false"
        assert req.headers["Authorization"] == "Bearer synthetic"
        assert "x-vnpt-gateway" not in req.headers
        return success(transcript="Xin chào", audio_url="private")

    stt = SmartVoice(headers={"Authorization": "Bearer synthetic"}, transport=httpx.MockTransport(respond))
    app = create_gateway({"stt": stt}, GATEWAY, 1)
    assert request(app).json() == {"stt": True, "ocr": False}
    assert request(app, "stt", WAV, key="").status_code == 403
    assert request(app, "stt", b"").status_code == 415
    assert request(app, "stt", PDF).status_code == 415
    assert request(app, "stt", WAV, "text/plain").status_code == 415
    assert request(app, "stt", bytes(MAX_SIZE)).status_code == 413
    result = request(app, "stt", WAV)
    assert result.json() == {"text": "Xin chào"}
    assert result.headers["Cache-Control"] == "no-store"
    assert request(app, "stt", WAV).status_code == 429
    assert not request(app).json()["stt"]


def test_ocr_upload_scan_and_result_only_from_assigned_session():
    urls = []
    base = "https://api.idg.vnpt.vn"
    scan = base + "/rpa-service/aidigdoc/v1/integration/ocr/scan-table"

    def respond(req):
        urls.append(str(req.url))
        assert req.method == "POST"
        if len(urls) == 1:
            assert PDF in req.content
            assert b'filename="sample.pdf"' in req.content
            assert b'name="title"' in req.content
            return success(hash="sample-hash")
        body = json.loads(req.content)
        if len(urls) == 2:
            assert body["file_hash"] == "sample-hash"
            assert body["file_type"] == "pdf"
            assert body["client_session"] == body["token"] != GATEWAY
            return success(session_id="sample-session")
        assert body == {"session_id": "sample-session"}
        return success(status="SUCCESS", pages=[{"lines": ["A", "B"]}, {"lines": ["C"]}])

    reader = SmartReader(headers={}, transport=httpx.MockTransport(respond), text_path=("pages", "lines"))
    app = create_gateway({"ocr": reader}, GATEWAY, 1)
    assert request(app, "ocr", PDF, "application/pdf").json() == {"text": "A\nB\nC"}
    assert urls == [base + "/file-service/v1/addFile", scan, scan + "/result"]


@pytest.mark.parametrize(
    "response,status",
    [
        (httpx.Response(401, text="private"), 502),
        (httpx.Response(307, headers={"Location": "https://invalid.invalid"}), 502),
        (httpx.Response(200, text="private"), 502),
        (httpx.Response(200, json={"message": "error", "object": {"transcript": "private"}}), 502),
        (success(transcript={"private": "data"}), 502),
        (success(transcript=" "), 422),
        (httpx.ReadTimeout("private"), 504),
    ],
)
def test_never_expose_provider_failures_or_retry(response, status):
    calls = []

    def respond(req):
        calls.append(req)
        if isinstance(response, Exception):
            raise response
        return response

    stt = SmartVoice(headers={}, transport=httpx.MockTransport(respond))
    app = create_gateway({"stt": stt}, GATEWAY, 1)
    result = request(app, "stt", WAV)
    assert result.status_code == status
    assert len(calls) == 1
    assert "private" not in result.text
    assert request(app, "stt", WAV).status_code == 429
