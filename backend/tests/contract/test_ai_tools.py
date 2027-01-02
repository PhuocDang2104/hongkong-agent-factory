"""Synthetic, network-free contract checks for the optional AI tools process."""

import asyncio
import json
from io import BytesIO
from reportlab.pdfgen.canvas import Canvas

import httpx
import pytest

from factory.adapters.models.recognition import DocumentReader, SpeechRecognition
from factory.adapters.models.intent_bridge import IntentBridge
from factory.bootstrap import intent_classifier, ai_recognizers
from factory.entrypoints.ai_tools import MAX_SIZE, create_gateway

GATEWAY = "synthetic" * 4
WAV = b"RIFF\x04\x00\x00\x00WAVE"
# Egress now requires a readable, locally inspected PDF, not just a magic prefix.
_buffer = BytesIO()
_page = Canvas(_buffer, invariant=True)
_page.drawString(50, 50, "Invoice 42")
_page.save()
PDF = _buffer.getvalue()


def test_unreadable_pdf_cannot_reach_external_reader():
    reader = DocumentReader(transport=httpx.MockTransport(lambda _: pytest.fail("Unexpected egress")))
    result = request(create_gateway({"ocr": reader}, GATEWAY, 1), "ocr", b"%PDF-1.4\n", "application/pdf")
    assert result.status_code == 422


def request(app, service="capabilities", content=None, media_type="audio/wav", key=GATEWAY):
    async def send():
        async with httpx.AsyncClient(
            base_url="http://test/api/ai/",
            headers={"X-ATOMS-Gateway": key, "Content-Type": media_type},
            transport=httpx.ASGITransport(app=app),
        ) as client:
            if content is None:
                return await client.get(service)
            return await client.post(service, content=content)

    return asyncio.run(send())


@pytest.fixture(autouse=True)
def synthetic_key(tmp_path, monkeypatch):
    key = tmp_path / "qwen"
    key.write_text("synthetic")
    monkeypatch.setenv("OPENROUTER_API_KEY_FILE", str(key))
    monkeypatch.delenv("QWEN_WORKSPACE_FILE", raising=False)


def success(transcript):
    return httpx.Response(200, json={"text": transcript})


def test_intent_bridge_is_opt_in_and_private(monkeypatch, tmp_path):
    path = tmp_path / "token"
    path.write_text(GATEWAY)
    monkeypatch.setenv("APP_MODE", "test")
    monkeypatch.setenv("AI_REGION", "gcp")
    monkeypatch.setenv("AI_APPROVED", "true")
    monkeypatch.setenv("ATOMS_INTENT_TOKEN_FILE", str(path))
    for url in ("http://bot.internal/", "https://example.org", "https://bot.internal@example.org"):
        monkeypatch.setenv("ATOMS_INTENT_BRIDGE", url)
        assert intent_classifier() is None
    monkeypatch.setenv("ATOMS_INTENT_BRIDGE", "https://bot.internal/classify")
    assert intent_classifier() is not None
    monkeypatch.setenv("AI_APPROVED", "false")
    assert intent_classifier() is None


@pytest.mark.parametrize("value, status", [
    ({"intent": "skills"}, 200),
    ({"intent": "skills", "reply": "send this"}, 502),
    ({"intent": "execute"}, 502),
])
def test_smartbot_receives_one_question_and_can_only_return_a_label(value, status):
    def classify(req):
        assert req.headers["Authorization"] == "Bearer " + GATEWAY
        assert "X-ATOMS-Gateway" not in req.headers
        assert json.loads(req.content) == {"text": "Where are skills?"}
        return httpx.Response(200, json=value)

    bridge = IntentBridge("https://bot.internal/classify", GATEWAY, httpx.MockTransport(classify))
    app = create_gateway({}, GATEWAY, 1, bridge)
    assert request(app).json()["intent"]
    assert request(app, "intent", b'{"text":"hello","history":[]}', "application/json").status_code == 422
    data = b'{"text":"Where are skills?"}'
    assert request(app, "intent", data, "application/json", "bad").status_code == 403
    result = request(app, "intent", data, "application/json")
    assert result.status_code == status
    if status == 200:
        assert result.json() == {"intent": "skills"}
    assert request(app, "intent", data, "application/json").status_code == 429
    assert not request(app).json()["intent"]


def test_service_selection_requires_private_region_approval_and_file(monkeypatch):
    monkeypatch.setenv("APP_MODE", "test")
    monkeypatch.setenv("AI_REGION", "hk")
    monkeypatch.delenv("AI_APPROVED", raising=False)
    assert not ai_recognizers()
    monkeypatch.setenv("AI_APPROVED", "true")
    assert set(ai_recognizers()) == {"stt", "ocr"}
    monkeypatch.setenv("AI_REGION", "outside")
    assert not ai_recognizers()
    monkeypatch.setenv("AI_REGION", "hk")
    monkeypatch.delenv("OPENROUTER_API_KEY_FILE")
    assert not ai_recognizers()


def test_disabled_service_and_gateway_credentials():
    assert request(create_gateway({}, "", 1), key="").status_code == 503
    app = create_gateway({}, GATEWAY, 1)
    assert request(app, key="wrong").status_code == 403
    assert request(app).json() == {"stt": False, "ocr": False}
    assert request(app, "stt", WAV).status_code == 503
    assert request(app, "ocr", PDF, "application/pdf").status_code == 503


def test_stt_validates_before_charge_and_returns_only_the_transcript():
    def respond(req):
        assert str(req.url) == "https://openrouter.ai/api/v1/audio/transcriptions"
        body = json.loads(req.content)
        assert req.method == "POST" and body["model"] == "qwen/qwen-audio-3.1-asr-flash"
        assert body["input_audio"]["format"] == "wav" and body["input_audio"]["data"]
        assert req.headers["Authorization"] == "Bearer synthetic"
        assert "x-atoms-gateway" not in req.headers
        return success(transcript="Xin chào")

    stt = SpeechRecognition(transport=httpx.MockTransport(respond))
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


@pytest.mark.parametrize("mime,data,kind", [("application/pdf", PDF, "file"),
                                             ("image/png", b"\x89PNG\r\n\x1a\n", "image_url")])
def test_ocr_uses_inline_data_and_returns_only_text(mime, data, kind):
    def respond(req):
        body = json.loads(req.content)
        assert req.url.path.endswith("/v1/chat/completions") and req.url.host == "openrouter.ai"
        if kind == "file":
            assert body["plugins"] == [{"id": "file-parser", "pdf": {"engine": "pdf-text"}}]
        else:
            assert "plugins" not in body
        assert body["model"] == "qwen/qwen3.7-plus" and body["messages"][0]["content"][0]["type"] == kind
        assert "X-ATOMS-Gateway" not in req.headers
        return httpx.Response(200, json={"choices": [{"finish_reason": "stop",
                             "message": {"content": "Invoice 42"}}], "metadata": "private"})

    reader = DocumentReader(transport=httpx.MockTransport(respond))
    result = request(create_gateway({"ocr": reader}, GATEWAY, 1), "ocr", data, mime)
    assert result.json() == {"text": "Invoice 42"}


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

    stt = SpeechRecognition(transport=httpx.MockTransport(respond))
    app = create_gateway({"stt": stt}, GATEWAY, 1)
    result = request(app, "stt", WAV)
    assert result.status_code == status
    assert len(calls) == 1
    assert "private" not in result.text
    assert request(app, "stt", WAV).status_code == 429


@pytest.mark.parametrize("test,served,ok", [
    (True, "qwen/qwen3.8-flash", True), (True, "unrequested", False),
    (False, "qwen/qwen3.7-plus", True),
])
def test_only_selected_qa_uses_fast_table_ocr(monkeypatch, test, served, ok):
    from factory.application.ports.recognition import RecognitionFailed
    monkeypatch.setenv("ATOMS_QA_RELEASE", "a" * 64)
    monkeypatch.setenv("ATOMS_LANGFUSE_ENVIRONMENT", "test-8104" if test else "production")
    monkeypatch.setenv("ATOMS_QA_OCR", "flash")

    def receive(req):
        data = json.loads(req.content)
        if test:
            assert data["model"] == "qwen/qwen3.8-flash"
            assert data["reasoning"] == {"enabled": False}
            assert data["provider"]["require_parameters"] is True
            assert "TAB" in data["messages"][0]["content"][-1]["text"]
        else:
            assert data["model"] == "qwen/qwen3.7-plus" and "reasoning" not in data
        return httpx.Response(200, json={"model": served, "provider": "test", "choices": [
            {"finish_reason": "stop", "message": {"content": "\tOak\t\t9\nAsh\t4\t10\t"}}]})

    reader = DocumentReader(transport=httpx.MockTransport(receive))
    if ok:
        assert asyncio.run(reader.recognize("application/pdf", PDF)) == "\tOak\t\t9\nAsh\t4\t10\t"
    else:
        with pytest.raises(RecognitionFailed):
            asyncio.run(reader.recognize("application/pdf", PDF))
