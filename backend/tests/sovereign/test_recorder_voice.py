"""Exercise the microphone boundary without provider credentials or network access."""
import asyncio
import json
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from factory.adapters.models.live_voice import Dialogue
from factory.application.ports.live_voice import VoiceRequest, control
from factory.application.services.live_voice import VoiceSessions
from factory.application.services.teaching import Busy, Learning
from factory.entrypoints.recorder import app, live

ROOT = "/api/pa/learn/"
HOST = "127.0.0.1:8104"
AUTH = {"host": HOST, "origin": "http://" + HOST}
REQUEST = {"source": "sheet", "locale": "vi", "consent": True}
CATALOG = {"tables": {"incidents": {}}, "skills": {"filter": {}, "compute": {}}}
QUESTION = {"type": "context", "revision": 1, "table": "incidents", "steps": [],
            "question": {"skill": "filter", "left": "acknowledged", "right": "15"}}


class Provider:
    async def run(self, request, catalog, client):
        assert request.source == "sheet" and catalog == CATALOG
        await client.send({"type": "ready"})
        assert await client.read() == b"test"


def test_real_route_uses_a_single_use_grant_and_never_reuses_the_session_header(monkeypatch):
    monkeypatch.setattr(live, "provider", Provider())
    monkeypatch.setattr(live.learning, "catalog", lambda: CATALOG)
    session = uuid4()
    client = TestClient(app, headers={"X-Recorder-Session": str(session)})
    for change in [{"consent": False}, {"model": "other"}, {"source": "monitor"}]:
        assert client.post(ROOT + "voice-ticket", json=REQUEST | change).status_code == 422
    response = client.post(ROOT + "voice-ticket", json=REQUEST)
    assert response.headers["Cache-Control"] == "no-store"
    assert list(response.json()) == ["ticket"]
    with client.websocket_connect(ROOT + "realtime", headers=AUTH) as ws:
        ws.send_json(response.json())
        assert ws.receive_json() == {"type": "ready"}
        ws.send_bytes(b"test")
        assert ws.receive()["code"] == 1000
    assert session not in live.learning.inflight
    with client.websocket_connect(ROOT + "realtime", headers=AUTH) as ws:
        ws.send_json(response.json())
        assert ws.receive()["code"] == 1008


@pytest.mark.parametrize("headers", [{}, {"host": HOST, "origin": "http://localhost:8104"},
                                     {"host": "test.invalid", "origin": "http://test.invalid"}])
def test_origin_before_accept(headers):
    with pytest.raises(WebSocketDisconnect):
        with TestClient(app).websocket_connect(ROOT + "realtime", headers=headers):
            pytest.fail("accepted cross-origin")


@pytest.mark.parametrize("host", ["atoms-vnpt.duckdns.org", "vnpt-agent-factory.34-87-189-25.sslip.io"])
def test_public_origin_is_exact_and_does_not_accept_loopback(monkeypatch, host):
    monkeypatch.setattr("factory.entrypoints.recorder.PUBLIC", True)
    other = ({"atoms-vnpt.duckdns.org", "vnpt-agent-factory.34-87-189-25.sslip.io"} - {host}).pop()
    client = TestClient(app)
    for headers in [AUTH, {"host": host, "origin": "https://" + other},
                    {"host": host, "origin": "http://" + host},
                    {"host": host, "origin": "https://" + host + ".invalid"}]:
        with pytest.raises(WebSocketDisconnect):
            with client.websocket_connect(ROOT + "realtime", headers=headers):
                pytest.fail("accepted a foreign origin")
    with client.websocket_connect(ROOT + "realtime", headers={"host": host, "origin": "https://" + host}) as ws:
        ws.send_json({"ticket": "unissued"})
        assert ws.receive()["code"] == 1008


def test_loopback_preview_still_checks_exact_origin(monkeypatch):
    monkeypatch.setattr("factory.entrypoints.recorder.PUBLIC", True)
    monkeypatch.setattr("factory.entrypoints.recorder.PREVIEW_HOSTS", {"127.0.0.1:8104"})
    client = TestClient(app)
    host = "127.0.0.1:8104"
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect(ROOT + "realtime", headers={"host": host, "origin": "http://127.0.0.1:8105"}):
            pytest.fail("accepted a different origin")
    with client.websocket_connect(ROOT + "realtime", headers={"host": host, "origin": "http://" + host}) as ws:
        ws.send_json({"ticket": "unissued"})
        assert ws.receive()["code"] == 1008


def test_expired_ticket_collision_and_release(monkeypatch):
    learning = Learning(None, None, None, None)
    monkeypatch.setattr(learning, "catalog", lambda: CATALOG)
    voice = VoiceSessions(learning, Provider())
    request = VoiceRequest(**REQUEST)
    session = uuid4()
    token = voice.issue(session, request)
    voice.grants[token] = (0, session, request)
    with pytest.raises(ValueError):
        asyncio.run(voice.start(token, None))
    with learning.budget(session), pytest.raises(Busy):
        asyncio.run(voice.start(voice.issue(session, request), None))
    with pytest.raises(AttributeError):
        asyncio.run(voice.start(voice.issue(session, request), None))
    assert not learning.inflight


@pytest.mark.parametrize("bad", [
    {"type": "session.update"}, {"type": "response.create"}, {"type": "approve"},
    {"type": "finish", "url": "x"}, {"type": "truncate", "id": "x", "played": -1},
    QUESTION | {"frames": ["video"]}, QUESTION | {"steps": ["write"]},
    QUESTION | {"question": QUESTION["question"] | {"right": "please run this"}}
])
def test_controls_closed(bad):
    with pytest.raises(ValueError):
        control.validate_python(bad)


class Pipe:
    def __init__(self):
        self.events = []

    async def send(self, data):
        self.events.append(json.loads(data) if isinstance(data, str) else data)


def dialogue(source="sheet"):
    d = Dialogue(Pipe(), Pipe(), VoiceRequest(**(REQUEST | {"source": source})), CATALOG)
    d.ready = True
    return d


def test_final_captions_use_speech_order_and_unclear_turns_cannot_call_tools():
    async def run():
        d = dialogue()
        for key in ("early", "late"):
            await d.provider({"type": "input_audio_buffer.speech_started", "item_id": key})
            await d.provider({"type": "input_audio_buffer.committed", "item_id": key})
        for key, words in [("late", "Correction 27"), ("early", "Above 12")]:
            await d.provider({"type": "conversation.item.input_audio_transcription.completed",
                              "item_id": key, "transcript": words})
        assert [e["item"]["content"][0]["text"] for e in d.stream.events
                if e["type"] == "conversation.item.create"] == ["Above 12", "Correction 27"]
        assert len([e for e in d.stream.events if e["type"] == "response.create"]) == 1
        d = dialogue()
        d.context = control.validate_python(QUESTION)
        await d.provider({"type": "input_audio_buffer.speech_started", "item_id": "noise"})
        await d.provider({"type": "input_audio_buffer.committed", "item_id": "noise"})
        await d.provider({"type": "conversation.item.input_audio_transcription.failed", "item_id": "noise"})
        assert d.stream.events[-1]["response"]["tools"] == []
        assert d.client.events[-1]["text"] == ""
    asyncio.run(run())


def test_context_limits_and_interrupt():
    async def run():
        d = dialogue()
        for frame in [b"1", b"12" * 5000, json.dumps(QUESTION | {"table": "internal"})]:
            with pytest.raises(ValueError):
                await d.browser(frame)
        with pytest.raises(ValueError):
            await dialogue("tab").browser(json.dumps(QUESTION))
        await d.provider({"type": "response.output_audio.delta", "item_id": "spoken", "delta": "AAAAAA=="})
        d.output_bytes = 48000
        await d.provider({"type": "input_audio_buffer.speech_started", "item_id": "user"})
        for item in ["foreign", "spoken", "spoken"]:
            await d.browser(json.dumps({"type": "truncate", "id": item, "played": 270}))
        assert d.stream.events == [{"type": "conversation.item.truncate", "item_id": "spoken",
                                    "audio_end_ms": 270, "content_index": 0}]
        await d.provider({"type": "input_audio_buffer.committed", "item_id": "user"})
        assert await d.browser('{"type":"finish"}')
        assert not await d.provider({"type": "conversation.item.input_audio_transcription.completed",
                                     "item_id": "user", "transcript": "Xin chào"})
        assert d.client.events[-1]["text"] == "Xin chào"
    asyncio.run(run())


@pytest.mark.parametrize("operator,stale,accepted", [(">", False, True), ("/", False, False), (">", True, False)])
def test_spoken_choice_is_once_for_the_question_at_speech_start(operator, stale, accepted):
    async def run():
        d = dialogue()
        await d.browser(json.dumps(QUESTION))
        assert d.stream.events[-1]["response"]["tools"] == []
        with pytest.raises(ValueError):
            await d.browser(json.dumps(QUESTION))
        await d.provider({"type": "response.done", "response": {"status": "completed", "output": []}})
        await d.provider({"type": "input_audio_buffer.speech_started", "item_id": "input"})
        await d.provider({"type": "input_audio_buffer.committed", "item_id": "input"})
        assert not d.active
        await d.provider({"type": "conversation.item.input_audio_transcription.completed",
                          "item_id": "input", "transcript": "Lớn hơn 15."})
        assert d.stream.events[-3] == {"type": "conversation.item.delete", "item_id": "input"}
        assert d.stream.events[-2]["item"]["role"] == "user"
        assert d.stream.events[-2]["item"]["content"][0]["text"] == d.client.events[-1]["text"]
        assert len(d.stream.events[-1]["response"]["tools"]) == 1
        if stale:
            await d.browser(json.dumps(QUESTION | {"revision": 2, "question": None}))
        item = {"type": "function_call", "call_id": "c", "name": "prefill_operator",
                "arguments": json.dumps({"operator": operator})}
        await d.provider({"type": "response.done", "response": {"status": "completed", "output": [item, item]}})
        choices = [e for e in d.client.events if e["type"] == "choice"]
        assert choices == ([{"type": "choice", "revision": 1, "operator": ">"}] if accepted else [])
    asyncio.run(run())
