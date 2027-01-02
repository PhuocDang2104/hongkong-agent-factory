"""Build-time downloads only. No hub clients, authentication or remote Python code."""
from hashlib import sha256
from pathlib import Path
from urllib.request import urlopen

REVISION = "c2a4dbf593c57f47004c5bc2d3770d311aee9c43"
ROOT = f"https://huggingface.co/Xenova/distilbert-base-multilingual-cased-ner-hrl/resolve/{REVISION}/"


def fetch(file, target, maximum, digest):
    with urlopen(ROOT + file, timeout=120) as source:
        data = source.read(maximum + 1)
        if not data or len(data) > maximum or sha256(data).hexdigest() != digest:
            raise ValueError("Invalid model artifact")
        Path(target).write_bytes(data)


fetch("tokenizer.json", "tokenizer.json", 10_000_000,
      "bf1b59b7b11c95f194f51708d918eea378e09d05f84c0e1656dc5180e8117088")
fetch("onnx/model_quantized.onnx", "model.onnx", 145_000_000,
      "24a0b98f4dd4cd92842f5a541272f86f760225a64a29928eddef14bdb2edb986")
