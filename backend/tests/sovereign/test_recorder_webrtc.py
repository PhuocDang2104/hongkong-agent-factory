import asyncio
import json
import pytest

from factory.adapters.models.qwen_live import OmniCall
from factory.application.ports.live_voice import VoiceRequest

REQUEST = {"locale": "vi", "source": "tab", "consent": True, "screen": True,
           "surface": "window", "transport": "hybrid"}


@pytest.mark.parametrize("values", [{"screen": False, "surface": None}, {"source": "sheet"},
                                     {"surface": "monitor"}, {"consent": False}, {"model": "other"},
                                     {"transport": "webrtc"}, {"purpose": "query"}])
def test_hybrid_requires_explicit_screen_consent(values):
    with pytest.raises(ValueError):
        VoiceRequest.model_validate(REQUEST | values)


def test_session_setup_and_refusal_of_browser_signaling():
    class Stream:
        def __init__(self):
            self.events = iter(["openrouter.session.started", "session.created", "session.updated"])
            self.sent = []

        async def recv(self):
            event = next(self.events, None)
            if event:
                return json.dumps({"type": event})
            await asyncio.Future()

        async def send(self, data):
            self.sent.append(json.loads(data) if isinstance(data, str) else data)

        async def read(self):
            while not self.sent:
                await asyncio.sleep(0)
            return None

    async def run():
        stream, client = Stream(), Stream()
        call = OmniCall(stream, client, VoiceRequest(**REQUEST), {}, None)
        await asyncio.wait_for(call.run(), 1)
        assert client.sent[0]["observer"].startswith("qwen/")
        assert stream.sent[0]["session"]["output_modalities"] == ["audio"]
        with pytest.raises(ValueError):
            await call.browser('{"type":"offer","sdp":"v=0"}')
    asyncio.run(run())
