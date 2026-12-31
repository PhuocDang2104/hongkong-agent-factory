"""Round trip synthetic speech through the deployed recorder adapter. No microphone or bank data."""
import asyncio
from base64 import b64decode

from factory.adapters.models.model_api import LIVE
from factory.adapters.models.qwen_live import OmniLive
from factory.adapters.models.speech import VoiceAdapter
from factory.application.ports.live_voice import VoiceRequest
from factory.application.ports.teaching import Speech


class Probe:
    def __init__(self, data):
        self.ready = asyncio.Event()
        self.data = bytes(14400) + data + bytes(72000)
        self.received = 0
        self.heard = []
        self.done = False

    async def send(self, event):
        if isinstance(event, bytes):
            self.received += len(event)
        elif event["type"] == "ready":
            assert event["model"] == LIVE
            self.ready.set()
        elif event["type"] == "heard" and event["text"]:
            self.heard.append(event["text"])
        elif event["type"] == "end":
            self.done = True

    async def read(self):
        await self.ready.wait()
        while not self.data and not self.done:
            await asyncio.sleep(.1)
        if self.done:
            return None
        block, self.data = self.data[:4800], self.data[4800:]
        await asyncio.sleep(.1)
        return block


async def check():
    speech = Speech(text="Please ask me which field to use.", locale="en", consent=True)
    clip = VoiceAdapter().speak(speech)
    probe = Probe(b64decode(clip["audio"])[44:])
    req = VoiceRequest(locale="en", source="tab", purpose="recorder", consent=True)
    await asyncio.wait_for(OmniLive(None).run(req, {}, probe), 40)
    assert probe.done and probe.received > 16000 and probe.heard
    print(LIVE, len(probe.heard), "utterances,", probe.received, "audio bytes")


asyncio.run(check())
