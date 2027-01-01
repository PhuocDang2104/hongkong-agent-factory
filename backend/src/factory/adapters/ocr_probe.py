"""Load only the immutable, release-scoped browser QA artifacts mounted by deployment."""
import json
import re
from hashlib import sha256
from pathlib import Path

from factory.application.services.verification_runner import OCRProbe

_ROOT = Path("/run/atoms-ocr")
_ASSETS = {"worker.min.js", "tesseract-core-lstm.wasm.js", "eng.traineddata.gz",
           "vie.traineddata.gz", "chi_tra.traineddata.gz"}


def _read(name):
    path = _ROOT / name
    if path.is_symlink() or not path.is_file() or path.stat().st_size > 512_000:
        raise ValueError("invalid_ocr_artifact")
    return path.read_bytes()


def load_ocr_probe(build: str) -> OCRProbe | None:
    """Reject stale proofs, unrecognized engines and text differing from the rendered challenge."""
    try:
        if not re.fullmatch("[a-f0-9]{64}", build):
            return None
        raw = _read("probe.json")
        proof = json.loads(raw)
        engine = _read("engine.json")
        manifest = json.loads(engine)
        png = _read("synthetic.png")
        rows = (("Red", str(22 + int(build[:2], 16) % 18)), ("Blue", str(62 + int(build[2:4], 16) % 18)))
        expected = "\n".join(f"Color: {color} Count: {count}" for color, count in rows)
        if (not png.startswith(b"\x89PNG\r\n\x1a\n") or
                proof != dict(build=build, expected=expected, text=expected,
                              png=sha256(png).hexdigest(), engine=sha256(engine).hexdigest()) or
                manifest["bundle"] != sha256(_read("readSource.js")).hexdigest() or
                set(manifest["assets"]) != _ASSETS or
                not all(re.fullmatch("[a-f0-9]{64}", key)
                        for key in (manifest["reader"], *manifest["assets"].values()))):
            return None
        return OCRProbe(proof["text"], rows, sha256(raw).hexdigest())
    except (OSError, TypeError, ValueError, KeyError, AttributeError, RecursionError):
        return None
