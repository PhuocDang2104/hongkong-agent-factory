"""Opt-in local NER. Disabled by default. An unavailable enabled detector blocks disclosure."""
import json
import base64
import os
import socket
from time import monotonic

_WINDOW = 4096
_OVERLAP = 128


def read_raster(data: bytes) -> str:
    path = os.environ.get("ATOMS_NER_SOCKET")
    if not path:
        if os.getenv("ATOMS_WORKFLOW_RELEASE") or os.getenv("PA_PUBLIC") == "1":
            raise ValueError("PRIVACY_SCAN_FAILED")
        return ""
    try:
        with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as client:
            client.settimeout(11)
            client.connect(path)
            client.sendall(json.dumps({"raster": base64.b64encode(data).decode()}).encode() + b"\n")
            with client.makefile("rb") as stream:
                line = stream.readline(310000)
        value = json.loads(line)
        if not isinstance(value, str) or not value.strip() or not line.endswith(b"\n"):
            raise ValueError
        return value
    except (OSError, ValueError, TypeError):
        raise ValueError("PRIVACY_SCAN_FAILED") from None


def _request(path, text, timeout):
    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as client:
        client.settimeout(timeout)
        client.connect(path)
        client.sendall(json.dumps(text, ensure_ascii=False).encode() + b"\n")
        with client.makefile("rb") as stream:
            line = stream.readline(65537)
    if len(line) > 65536 or not line.endswith(b"\n"):
        raise ValueError
    spans = json.loads(line)
    if not isinstance(spans, list):
        raise ValueError
    for start, end, kind in spans:
        if (type(start) is not int or type(end) is not int or not 0 <= start < end <= len(text)
                or kind not in ("PERSON", "ADDRESS")):
            raise ValueError
        yield start, end, kind


def detect(text: str) -> list[tuple[int, int, str]]:
    """Return Unicode code-point offsets into the exact original string, without sending it over TCP."""
    path = os.environ.get("ATOMS_NER_SOCKET")
    if not path or not text.strip():
        return []
    if not path.startswith("/") or len(text) > 125_000:
        raise ValueError("NER_INPUT")
    spans = set()
    deadline = monotonic() + 30
    try:
        for offset in range(0, len(text), _WINDOW - _OVERLAP):
            remaining = deadline - monotonic()
            if remaining <= 0:
                raise TimeoutError
            sample = text[offset:offset + _WINDOW]
            for start, end, kind in _request(path, sample, min(remaining, 8)):
                spans.add((start + offset, end + offset, kind))
            if offset + _WINDOW >= len(text):
                break
    except (OSError, ValueError, TypeError, RecursionError):
        raise ValueError("NER_UNAVAILABLE") from None
    # Coalesce overlapping windows only. Adjacent people remain distinct identities.
    merged = []
    for start, end, kind in sorted(spans):
        if merged and merged[-1][1] > start:
            left, right, previous = merged.pop()
            merged.append((left, max(right, end), previous))
        else:
            merged.append((start, end, kind))
    return merged
