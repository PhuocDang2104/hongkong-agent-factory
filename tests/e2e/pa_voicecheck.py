"""Generate a synthetic reply and check a real streaming session in an isolated QA container."""
import asyncio
from base64 import b64decode
import json
from pathlib import Path

from factory.adapters.models.live_voice import Model APIConversation
from factory.adapters.models.speech import Model APIVoice
from factory.application.ports.live_voice import VoiceRequest
from factory.application.ports.teaching import Speech

folder = Path("/evidence")
path = folder / "voice-answer.wav"
if not path.exists():
    phrase = "Chỉ lấy những dòng lớn hơn mười lăm phút, không lấy trường hợp bằng mười lăm."
    audio, caption = Model APIVoice().narrate(Speech(text=phrase, locale="vi", consent=True))
    print("Synthetic reply", caption)
    path.write_bytes(b64decode(audio["audio"]))


class Probe:
    def __init__(self):
        self.queue = asyncio.Queue()
        self.turn = self.audio = 0
        self.text = ""
        self.chosen = None

    async def read(self):
        return await self.queue.get()

    async def speak(self):
        data = path.read_bytes()[44:] + bytes(48000 * 2)
        for i in range(0, len(data), 3840):
            await self.queue.put(data[i:i+3840])
            await asyncio.sleep(.08)

    async def send(self, event):
        if isinstance(event, bytes):
            self.audio += len(event)
        elif event["type"] == "caption":
            self.text += event["text"]
        elif event["type"] == "end":
            print("PA", self.text)
            self.text = ""
            self.turn += 1
            if self.turn == 1:
                await self.queue.put(json.dumps({"type": "context", "table": "incidents", "revision": 1,
                                                 "steps": [], "question": {
                                                     "skill": "filter", "left": "acknowledged", "right": "15"}}))
            elif self.turn == 2:
                self.task = asyncio.create_task(self.speak())
            elif self.turn >= 4 or not self.chosen:
                await self.queue.put(None)
        else:
            print(event, flush=True)
            if event["type"] == "choice":
                self.chosen = event["operator"]


async def check():
    probe = Probe()
    request = VoiceRequest(locale="vi", source="sheet", consent=True)
    catalog = {"tables": {"incidents": {}}, "skills": {"filter": {}}}
    async with asyncio.timeout(40):
        await Model APIConversation().run(request, catalog, probe)
    assert probe.audio > 24000 and probe.chosen == ">", (probe.audio, probe.chosen)


asyncio.run(check())
