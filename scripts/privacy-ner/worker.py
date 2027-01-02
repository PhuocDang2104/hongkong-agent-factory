"""Air-gapped one-request-per-socket span recognizer. Never logs user input."""
import json
import os
from pathlib import Path
import re
import socket
import base64
import subprocess

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

SOCKET = Path(os.environ.get("ATOMS_NER_SOCKET", "/run/atoms-privacy/ner.sock"))
ADDRESS = re.compile(
    r"(?:\b(?:address|located at|lives? (?:in|at)|ship to|delivery to|resides? (?:in|at)|"
    r"địa chỉ|trú tại|cư trú|sống tại|giao đến)\b|住址|地址|居住在|送往)[^\n;|。；]{0,72}$", re.I,
)
LABELS = {3: "PERSON", 4: "PERSON", 7: "ADDRESS", 8: "ADDRESS"}
OPTIONS = ort.SessionOptions()
OPTIONS.intra_op_num_threads = OPTIONS.inter_op_num_threads = 1
OPTIONS.enable_cpu_mem_arena = False
OPTIONS.log_severity_level = 4
MODEL = ort.InferenceSession("model.onnx", OPTIONS, providers=["CPUExecutionProvider"])
TOKENIZER = Tokenizer.from_file("tokenizer.json")
TOKENIZER.enable_truncation(max_length=256, stride=48)


def predict(encoding):
    inputs = {"input_ids": encoding.ids, "attention_mask": encoding.attention_mask,
              "token_type_ids": encoding.type_ids}
    feed = {v.name: np.asarray([inputs[v.name]], dtype=np.int64) for v in MODEL.get_inputs()}
    scores = MODEL.run(None, feed)[0][0]
    if scores.shape != (len(encoding.ids), 9) or not np.isfinite(scores).all():
        raise ValueError
    # Softmax probability of the winning class, with max subtraction for numerical stability.
    confidence = 1 / np.exp(scores - scores.max(axis=1, keepdims=True)).sum(axis=1)
    active = None
    for label, (start, end), score in zip(scores.argmax(axis=1), encoding.offsets, confidence, strict=True):
        kind = LABELS.get(label)
        if active and (kind != active[2] or label in (3, 7) or start - active[1] > 1):
            yield active
            active = None
        if kind is None or end <= start:
            continue
        if active:
            active[1] = end
            active[3].append(score)
        else:
            active = [start, end, kind, [score]]
    if active:
        yield active


def recognize(text):
    if not isinstance(text, str) or len(text) > 4096:
        raise ValueError
    encoded = TOKENIZER.encode(text)
    result = set()
    for window in (encoded, *encoded.overflowing):
        for start, end, kind, confidence in predict(window):
            if sum(confidence) / len(confidence) < 0.80 or end - start < 2:
                continue
            if kind == "ADDRESS" and not ADDRESS.search(text[max(0, start - 100):start]):
                continue
            # Do not replace substrings of aliases or program identifiers.
            if (not text[start:end].isalpha() and not any(c.isspace() for c in text[start:end])
                    and not any(c in "-’'" for c in text[start:end])):
                continue
            if "_" in text[start:end] or start and text[start-1] in "[_" or text[end:end+1] in ("]", "_"):
                continue
            result.add((start, end, kind))
    return sorted(result)


def raster(job):
    """Independent optical check. No shell, no filenames from callers and no temp files."""
    image = base64.b64decode(job["raster"], validate=True)
    if not image.startswith((b"\xff\xd8\xff", b"\x89PNG\r\n\x1a\n")):
        raise ValueError
    result = subprocess.run(
        ["tesseract", "stdin", "stdout", "-l", "eng+vie+chi_tra+chi_sim", "--psm", "11"],
        input=image, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, check=True, timeout=8,
    ).stdout.decode().strip()
    if not result or len(result) > 50000:
        raise ValueError
    return result


def serve():
    # A dedicated, non-public bind mount is the only listening surface.
    if SOCKET.is_socket():
        SOCKET.unlink()
    os.umask(0o117)
    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as server:
        server.bind(str(SOCKET))
        server.listen(8)
        while True:
            client, _ = server.accept()
            with client:
                client.settimeout(5)
                try:
                    with client.makefile("rb") as stream:
                        request = stream.readline(14_000_001)
                    if len(request) > 14_000_000 or not request.endswith(b"\n"):
                        raise ValueError
                    value = json.loads(request)
                    spans = raster(value) if isinstance(value, dict) else recognize(value)
                    client.sendall(json.dumps(spans).encode() + b"\n")
                except Exception:
                    # A closed socket, never an empty list, signals failure to the caller.
                    continue


if __name__ == "__main__":
    serve()
