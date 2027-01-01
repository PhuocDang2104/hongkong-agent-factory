"""Read a single uploaded synthetic file without persisting its bytes."""
import base64
import json
import subprocess
import sys
from threading import BoundedSemaphore

from factory.application.ports.planning_errors import Busy
from . import reference_reader

slots = BoundedSemaphore(2)


def read_reference(name, encoded):
    suffix = name.rpartition(".")[2].lower()
    if suffix not in reference_reader.KINDS:
        raise ValueError("INVALID_FORMAT")
    return _read(suffix, base64.b64decode(encoded, validate=True))


def read_conversion(target, raw):
    if target not in {"docx", "pptx"}:
        raise ValueError("INVALID_FORMAT")
    return _read("converted-" + target, raw)


def inspect_office(kind, raw):
    if kind not in {"docx", "xlsx", "pptx"}:
        raise ValueError("INVALID_FORMAT")
    _read("inspect-" + kind, raw)


def _read(suffix, raw):
    # A third chat may arrive while both parsers are busy. Wait one bounded
    # reader lifetime without raising the number of parser processes.
    if not slots.acquire(timeout=7):
        raise Busy
    try:
        proc = subprocess.run([sys.executable, "-I", "-B", reference_reader.__file__, suffix],
                              input=raw, env={}, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=6)
        if proc.returncode:
            raise ValueError("UNREADABLE_REFERENCE")
        return json.loads(proc.stdout)
    except subprocess.TimeoutExpired:
        raise ValueError("REFERENCE_TIMEOUT") from None
    finally:
        slots.release()
