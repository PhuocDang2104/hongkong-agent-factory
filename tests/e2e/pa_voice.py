"""Live provider probe. Synthetic utterances only. No reference strings flow to transcription."""
from base64 import b64decode
import os
from pathlib import Path

from factory.adapters.models.speech import Model APIVoice
from factory.application.ports.teaching import Audio, Speech

voice = Model APIVoice()
failed = []
for name, phrase, terms in [
    ("vi", "Hãy lọc các sự cố mất hơn mười lăm phút để xác nhận.",
     ["lọc", "sự cố", "hơn", "15|mười lăm", "phút", "xác nhận"]),
    ("vi-order", "Sắp xếp các dịch vụ theo độ trễ tăng dần.", ["dịch vụ", "độ trễ", "tăng dần"]),
    ("vi-limit", "Không lấy những dòng có số tiền bằng không.", ["không lấy", "số tiền", "bằng 0|bằng không"]),
    ("en", "Sort the services by recovery time, highest first.", ["services", "recovery", "highest"]),
]:
    lang = name.split("-")[0]
    result, spoken = voice.narrate(Speech(text=phrase, locale=lang, consent=True))
    clip = b64decode(result["audio"])
    assert clip[:4] == b"RIFF" and len(clip) > 16000
    path = Path(os.environ["ATOMIX_EVIDENCE"]) / f"voice-{name}.wav"
    path.write_bytes(clip)
    transcript = voice.listen(Audio(audio=result["audio"], locale=lang, format="wav", consent=True))
    print(name, result["model"], len(clip), spoken, transcript)
    if name == "vi":
        assert transcript.get("verified_by") == result["model"]
    for channel, text in (("narration", spoken), ("recognition", transcript["text"])):
        for term in terms:
            if not any(word in text.lower() for word in term.split("|")):
                failed.append([name, channel, term])
assert not failed, failed
