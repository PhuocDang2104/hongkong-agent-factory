"""Resolve a user-selected document tool, never an inferred provider fallback."""
import asyncio
from collections.abc import Callable
from dataclasses import dataclass

from ..ports.documents import MEDIA, TOOLS, DocumentRequest, DocumentService
from ..ports.recognition import NoText, RecognitionFailed, Recognizer


@dataclass
class DocumentTools:
    scnet: DocumentService
    vision: Recognizer
    enabled: Callable[[str], bool]

    async def read(self, request: DocumentRequest):
        if not self.enabled(TOOLS[request.tool].provider):
            raise PermissionError
        content = request.content()
        async with asyncio.timeout(65):
            if request.tool == "vision.ocr":
                result = {"text": await self.vision.recognize(MEDIA[request.extension], content)}
            else:
                result = await self.scnet.read(request, content)
        text = result["text"].strip(" \r\n")
        if not text.strip():
            raise NoText
        if "\0" in text:
            raise RecognitionFailed
        return {**result, "text": text[:60_000], "clipped": result.get("clipped", False) or len(text) > 60_000}
