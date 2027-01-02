"""Preflight the actual bytes before disclosure. A browser's consent flag is not proof of redaction."""
from .references import _read
from .local_ner import detect, read_raster
from factory.domain.privacy import protect_text


def verify_media(kind, data):
    if kind in {"docx", "pptx", "xlsx", "pdf"}:
        inspection = _read("private-" + kind, data)
        if inspection["clipped"] or not inspection["text"].strip():
            raise ValueError("INCOMPLETE_DOCUMENT")
        text = inspection["text"]
    else:
        # The web client reconstructs an allowlist of OCR boxes. The private worker
        # independently scans direct uploads and the result of browser redaction.
        text = read_raster(data)
    if text and (protect_text(text) != text or detect(text)):
        raise ValueError("PRIVATE_MEDIA")
