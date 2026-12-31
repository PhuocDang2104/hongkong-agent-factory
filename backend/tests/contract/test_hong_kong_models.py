"""Synthetic transports. No provider keys, network, microphone or customer data."""
import asyncio
import base64
from contextlib import nullcontext
import json

import pytest

from factory.adapters.models import model_api as api, speech
from factory.adapters.models.qwen_live import OmniCall, setup
from factory.application.ports.live_voice import VoiceRequest
from factory.application.ports.teaching import Audio, Speech


@pytest.fixture(autouse=True)
def profiles(tmp_path, monkeypatch):
    for key in ("KIMI_API_KEY", "QWEN_API_KEY", "DEEPSEEK_API_KEY", "ATOMS_COMPAT_KEY", "QWEN_WORKSPACE"):
        file = tmp_path / key
        file.write_text("synthetic-" + key if key != "QWEN_WORKSPACE" else "sample.ap-southeast-1")
        monkeypatch.setenv(key + "_FILE", str(file))


def test_kimi_reasoning_uses_own_key_and_preserves_complete_tool_turn(monkeypatch):
    assert api.profiles() == ("kimi-k3.1-pro", "qwen-plus", "qwen-plus")
    message = {"role": "assistant", "content": None, "reasoning_content": "opaque synthetic trace",
               "tool_calls": [{"type": "function", "id": "lookup-1",
                               "function": {"name": "lookup", "arguments": "{}"}}]}
    calls = []

    def post(url, *, headers, json, **kwargs):
        assert headers["Authorization"] == "Bearer synthetic-KIMI_API_KEY"
        assert url == "https://api.moonshot.ai/v1/chat/completions"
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


def test_routes_when_teammate_configures_one_service(monkeypatch):
    monkeypatch.delenv("QWEN_API_KEY_FILE")
    monkeypatch.delenv("DEEPSEEK_API_KEY_FILE")
    assert api.profiles() == (api.REASONER,) * 3
    with pytest.raises(ValueError):
        api.key_for(api.LIVE)
    monkeypatch.delenv("KIMI_API_KEY_FILE")
    assert api.profiles()[0].startswith("gpt-")
    with pytest.raises(ValueError):
        api.key_for(api.REASONER)


def test_qwen_listen_and_verbatim_readback(monkeypatch):
    def post(url, *, json, headers, **kwargs):
        assert headers["Authorization"] == "Bearer synthetic-QWEN_API_KEY"
        assert json["model"] == api.ASR and url.startswith("https://sample.ap-southeast-1.maas.")
        return api.httpx.Response(200, request=api.httpx.Request("POST", url),
                                  json={"choices": [{"message": {"content": "after day 7"},
                                                     "finish_reason": "stop"}]})

    monkeypatch.setattr(speech.httpx, "post", post)
    clip = Audio(locale="en", format="wav", consent=True,
                 audio=base64.b64encode(b"RIFF" + bytes(200)).decode())
    result = speech.VoiceAdapter().listen(clip)
    assert result["uncertain"] and result["model"] == api.ASR
    events = iter([{"type": "session.created"}, {"type": "session.updated"},
                   {"type": "response.audio.delta", "delta": "AAAAAA=="}, {"type": "session.finished"}])
    sent = []

    class Stream:
        def send(self, data):
            sent.append(json.loads(data))

        def recv(self, timeout):
            return json.dumps(next(events))

    def connect(url, **kwargs):
        assert url == "wss://sample.ap-southeast-1.maas.aliyuncs.com/api-ws/v1/realtime?model=" + api.TTS
        assert kwargs["additional_headers"]["Authorization"] == "Bearer synthetic-QWEN_API_KEY"
        return nullcontext(Stream())

    monkeypatch.setattr(speech, "connect", connect)
    spoken = speech.VoiceAdapter().speak(Speech(locale="en", text="Review the draft.", consent=True))
    assert base64.b64decode(spoken["audio"]).startswith(b"RIFF") and spoken["model"] == api.TTS
    assert sent[1]["text"] == "Review the draft." and sent[-1]["type"] == "session.finish"


class Sink:
    def __init__(self):
        self.events = []

    async def send(self, data):
        self.events.append(data)


def test_one_final_query_turn_never_plays_the_omni_assistant_in_parallel():
    async def scenario():
        request = VoiceRequest(source="tab", locale="en", purpose="query", consent=True)
        assert setup(request)["modalities"] == ["text"]
        client, server = Sink(), Sink()
        call = OmniCall(server, client, request, {}, None)
        await call.provider({"type": "session.updated"})
        await call.browser(bytes(3072))
        assert json.loads(server.events[0])["type"] == "input_audio_buffer.append"
        await call.provider({"type": "input_audio_buffer.speech_started", "item_id": "1"})
        await call.provider({"type": "input_audio_buffer.committed", "item_id": "1"})
        await call.provider({"type": "response.created", "response": {"id": "a"}})
        assert not await call.provider({"type": "conversation.item.input_audio_transcription.completed",
                                        "item_id": "1", "transcript": "Add a review step"})
        assert [e["type"] for e in client.events] == ["ready", "speech", "thinking", "heard"]
        assert client.events[1]["id"] == client.events[-1]["id"]
        assert client.events[0]["model"] == api.LIVE
    asyncio.run(scenario())


def test_realtime_voice_output_stops_at_barge_in_and_rejects_unsolicited_screen():
    async def scenario():
        request = VoiceRequest(source="sheet", locale="vi", consent=True)
        assert setup(request)["audio"]["input"]["format"]["sample_rate"] == 24000
        client = Sink()
        call = OmniCall(Sink(), client, request, {}, None)
        await call.provider({"type": "session.updated"})
        await call.provider({"type": "response.created", "response": {"id": "r"}})
        audio = {"type": "response.audio.delta", "response_id": "r", "delta": "AAAAAA=="}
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
