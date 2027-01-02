"""Bounded push-to-talk and on-demand narration on the test server."""
import base64
import io
import re
import wave

import httpx

from .recognition import transcript
from .model_api import ASR, ROUTER, TTS, audio_request, key_for

from factory.application.ports.teaching import Audio, Speech
from factory.application.services.privacy import protect_text
from factory.domain.sheets import ensure

HEADERS = {"webm": b"\x1aE\xdf\xa3", "ogg": b"OggS", "wav": b"RIFF"}


def as_wave(samples: bytes) -> str:
    ensure(samples and len(samples) % 2 == 0, "NO_AUDIO")
    file = io.BytesIO()
    with wave.open(file, "wb") as w:
        w.setparams((1, 2, 24000, 0, "NONE", "not compressed"))
        w.writeframes(samples)
    return base64.b64encode(file.getvalue()).decode("ascii")


def quantities(text: str) -> list[str]:
    return re.findall(r"[+-]?\d+(?:[.,]\d+)*", text)


def transcribe(fmt: str, raw: bytes, locale: str) -> str:
    response = httpx.post(ROUTER + "/audio/transcriptions", timeout=30, trust_env=False,
                          headers=key_for(ASR), json={**audio_request(fmt, raw), "language": locale})
    response.raise_for_status()
    return transcript(response.json())[:900]


class VoiceAdapter:
    def listen(self, clip: Audio) -> dict:
        raw = base64.b64decode(clip.audio, validate=True)
        ensure(raw[4:8] == b"ftyp" if clip.format == "mp4" else raw.startswith(HEADERS[clip.format]),
               "BAD_AUDIO")
        text = transcribe(clip.format, raw, clip.locale)
        return {"text": text, "model": ASR, "uncertain": bool(quantities(text))}

    def speak(self, message: Speech) -> dict:
        voice = "qwen-audio-3.1-tts-flash-may_vi" if message.locale == "vi" else "longanhuan_v3.1"
        body = {"model": TTS, "voice": voice, "input": protect_text(message.text), "response_format": "pcm"}
        pcm = bytearray()
        with httpx.stream("POST", ROUTER + "/audio/speech", headers=key_for(TTS),
                          json=body, timeout=45, trust_env=False) as response:
            response.raise_for_status()
            ensure(response.headers.get("content-type", "").split(";")[0] in
                   {"audio/pcm", "application/octet-stream"}, "SPEECH_FAILED")
            for chunk in response.iter_bytes():
                ensure(len(pcm) + len(chunk) <= 3_600_000, "SPEECH_FAILED")
                pcm.extend(chunk)
        return {"audio": as_wave(bytes(pcm)), "model": TTS, "format": "wav"}

    def narrate(self, message: Speech) -> tuple[dict, str]:
        return self.speak(message), ""
