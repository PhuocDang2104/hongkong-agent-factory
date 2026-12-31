"""One bounded microphone utterance becomes one Query. Only the final transcript leaves this adapter."""
import asyncio
import base64
from time import monotonic
from uuid import uuid4

from factory.application.ports.live_voice import Channel, Finish, VoiceRequest, control
from factory.domain.sheets import ensure

from .model_api import ASR
from .speech import as_wave, transcribe


async def query_turn(request: VoiceRequest, client: Channel):
    await client.send({"type": "ready", "model": ASR})
    pcm = bytearray()
    ident = uuid4().hex
    start = monotonic()
    total = silence = voiced = 0
    speaking = False
    while True:
        data = await client.read()
        if data is None:
            return
        if not isinstance(data, bytes):
            ensure(len(data) <= 1500 and isinstance(control.validate_json(data), Finish), "BAD_CONTROL")
            break
        total += len(data)
        ensure(0 < len(data) <= 9600 and not len(data) % 2 and
               total <= 48000 * min(125, monotonic() - start + 2), "BAD_PCM")
        pcm.extend(data)
        # 24 kHz mono PCM16. Retain 400 ms of onset and end after 760 ms of quiet.
        samples = memoryview(data).cast("h")
        active = sum(x*x for x in samples) > len(samples) * 260**2
        silence = 0 if active else silence + len(data)
        if not speaking:
            voiced = voiced + len(data) if active else max(0, voiced - len(data))
            del pcm[:-19200]
            if voiced >= 3840:
                speaking = True
                await client.send({"type": "speech", "id": ident})
        if speaking and (silence >= 36480 or len(pcm) >= 48000*24):
            break
    if not speaking:
        return
    await client.send({"type": "thinking"})
    wav = base64.b64decode(as_wave(bytes(pcm)))
    text = await asyncio.to_thread(transcribe, "wav", wav, request.locale)
    await client.send({"type": "heard", "id": ident, "text": text})
