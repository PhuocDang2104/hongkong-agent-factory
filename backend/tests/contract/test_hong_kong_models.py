"""Synthetic transports. No provider keys, network, microphone or customer data."""
import asyncio
import base64
from contextlib import nullcontext

import httpx
import pytest

from factory.adapters.models import model_api as api, speech
from factory.adapters.models.qwen_live import OmniCall, setup
from factory.application.ports.live_voice import VoiceRequest
from factory.application.ports.teaching import Audio, Speech


@pytest.fixture(autouse=True)
def profiles(tmp_path, monkeypatch):
    for key in ("SCNETAI_API_KEY", "OPENROUTER_API_KEY"):
        file = tmp_path / key
        file.write_text("synthetic-" + key)
        monkeypatch.setenv(key + "_FILE", str(file))


def test_kimi_reasoning_uses_own_key_and_preserves_complete_tool_turn(monkeypatch):
    assert api.profiles() == ("Kimi-K3.1-Pro", api.VISION, api.VISION)
    message = {"role": "assistant", "content": None, "reasoning_content": "opaque synthetic trace",
               "tool_calls": [{"type": "function", "id": "lookup-1",
                               "function": {"name": "lookup", "arguments": "{}"}}]}
    calls = []

    def post(url, *, headers, json, **kwargs):
        assert headers["Authorization"] == "Bearer synthetic-SCNETAI_API_KEY"
        assert url == "https://api.scnet.ai/api/llm/v1/chat/completions"
        assert json["reasoning_effort"] == "high"
        assert "thinking" not in json and "temperature" not in json
        assert json["max_completion_tokens"] > 8192
        calls.append(url)
        if len(calls) == 1:
            assert json["tool_choice"] == "required"
            choice = {"message": message, "finish_reason": "tool_calls"}
        else:
            assert json["messages"][-2] == message
            assert json["messages"][-1]["tool_call_id"] == "lookup-1"
            choice = {"message": {"content": "Reviewed"}, "finish_reason": "stop"}
        return api.httpx.Response(200, json={"choices": [choice]}, request=api.httpx.Request("POST", url))

    monkeypatch.setattr(api.httpx, "post", post)
    payload = {"model": api.REASONER, "reasoning": {"effort": "medium"}, "max_output_tokens": 8192,
               "tool_choice": "required", "tools": [{"name": "lookup", "parameters": {"type": "object"}}],
               "input": [{"role": "user", "content": "Review the steps."}]}
    data, _, _ = api.send(payload, 10)
    payload["input"].extend(data["output"])
    payload["input"].append({"type": "function_call_output", "call_id": "lookup-1", "output": "[]"})
    payload["tool_choice"] = "none"
    answer, _, _ = api.send(payload, 10)
    assert "opaque" not in str(answer) and "Reviewed" in str(answer)
    assert len(calls) == 2


def test_qwen_audio_endpoints(monkeypatch):
    def post(url, **kw):
        assert url == api.ROUTER + "/audio/transcriptions"
        assert kw["headers"]["Authorization"] == "Bearer synthetic-OPENROUTER_API_KEY"
        assert kw["json"]["model"] == api.ASR
        return httpx.Response(200, json={"text": "after 7 days"}, request=httpx.Request("POST", url))

    def stream(method, url, **kw):
        assert url == api.ROUTER + "/audio/speech"
        assert kw["json"]["model"] == api.TTS and kw["json"]["voice"].endswith("_vi")
        return nullcontext(httpx.Response(200, content=bytes(480), headers={"content-type": "audio/pcm"},
                                         request=httpx.Request(method, url)))

    monkeypatch.setattr(httpx, "post", post)
    monkeypatch.setattr(httpx, "stream", stream)
    service = speech.VoiceAdapter()
    clip = service.speak(Speech(consent=True, locale="vi", text="Sau bảy ngày"))
    assert base64.b64decode(clip["audio"]).startswith(b"RIFF")
    heard = service.listen(Audio(consent=True, locale="vi", audio=clip["audio"], format="wav"))
    assert heard == {"model": api.ASR, "text": "after 7 days", "uncertain": True}


class Sink:
    def __init__(self):
        self.events = []

    async def send(self, data):
        self.events.append(data)


def test_one_final_query_turn_never_plays_the_omni_assistant_in_parallel(monkeypatch):
    from factory.adapters.models import query_audio

    async def scenario():
        request = VoiceRequest(source="tab", locale="en", purpose="query", consent=True)
        client = Sink()
        chunks = iter([b"\x10\x08"*2400]*3 + [bytes(4800)]*10)

        async def read():
            return next(chunks)

        client.read = read
        monkeypatch.setattr(query_audio, "transcribe", lambda fmt, wav, lang: "Review")
        await query_audio.query_turn(request, client)
        assert [e["type"] for e in client.events] == ["ready", "speech", "thinking", "heard"]
        assert client.events[1]["id"] == client.events[-1]["id"]
        assert client.events[0]["model"] == api.ASR
    asyncio.run(scenario())


def test_realtime_voice_output_stops_at_barge_in_and_rejects_unsolicited_screen():
    async def scenario():
        request = VoiceRequest(source="sheet", locale="vi", consent=True)
        assert setup(request)["audio"]["input"]["format"]["rate"] == 16000
        client = Sink()
        call = OmniCall(Sink(), client, request, {}, None)
        await call.provider({"type": "session.updated"})
        await call.provider({"type": "response.created", "response": {"id": "r"}})
        audio = {"type": "response.output_audio.delta", "response_id": "r", "delta": "AAAAAA=="}
        await call.provider(audio)
        assert client.events[-1] == bytes(4)
        await call.provider({"type": "input_audio_buffer.speech_started", "item_id": "2"})
        await call.provider(audio)
        assert client.events[-1]["type"] == "speech"
        with pytest.raises(ValueError):
            await call.browser('{"type":"frame","seq":1,"ms":1}')
        with pytest.raises(ValueError):
            await call.browser(b"X")
    asyncio.run(scenario())


def test_document_routes_only_the_pdf_to_text_parser():
    def payload(part):
        return {"model": api.VISION, "input": [{"role": "user", "content": [part]}]}

    pdf = payload({"type": "input_file", "file_data": "data:application/pdf;base64,JVBERg=="})
    assert api.chat_request(pdf)["plugins"] == [{"id": "file-parser", "pdf": {"engine": "pdf-text"}}]
    image = payload({"type": "input_image", "image_url": "data:image/png;base64,AAAA"})
    assert "plugins" not in api.chat_request(image)
