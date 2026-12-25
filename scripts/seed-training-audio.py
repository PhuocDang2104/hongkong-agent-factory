"""Read synthetic SR rows on stdin, emit a narrowly scoped Postgres seed. Run with espeak-ng."""
import io
import re
import subprocess
import sys
import wave

for line in sys.stdin:
    reference, transcript = line.strip().split("|", 1)
    if not re.fullmatch(r"SR-\d{3}", reference) or not transcript.isascii() or len(transcript) > 350:
        raise ValueError("Unexpected training row")
    raw = subprocess.check_output(["espeak-ng", "-v", "en-us", "-s", "145", "--stdout", "--stdin"],
                                  input=transcript.encode())
    buf = io.BytesIO()
    # Fix the streaming WAV header so a browser can seek to the end of the clip.
    with wave.open(io.BytesIO(raw)) as src, wave.open(buf, "wb") as dst:
        dst.setparams(src.getparams())
        dst.writeframes(src.readframes(500000))
    print(f"UPDATE shared.training_call SET audio=decode('{buf.getvalue().hex()}','hex') "
          f"WHERE owner='an.tm@acb.example' AND reference='{reference}' AND audio IS NULL;")
