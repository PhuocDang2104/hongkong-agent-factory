"""One synthetic document, one user-selected reader, no task or URL supplied by an agent."""
import base64
from dataclasses import dataclass
from typing import Literal, Protocol

from pydantic import BaseModel, ConfigDict, Field, model_validator

REPORT_SOURCES = ("imageInput", "textInput", "documentInput")
IMAGES = ("png", "jpg", "jpeg")
OFFICE = ("docx", "xlsx", "pptx")
MEDIA = {
    "pdf": "application/pdf", "png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
}
SIGNATURE = {"pdf": b"%PDF-", "png": b"\x89PNG\r\n\x1a\n", "jpg": b"\xff\xd8\xff",
             "jpeg": b"\xff\xd8\xff", **dict.fromkeys(OFFICE, b"PK\x03\x04")}


@dataclass(frozen=True)
class Tool:
    provider: str
    extensions: tuple[str, ...]
    experimental: bool = False
    outputs: tuple[str, ...] = ("text",)


TOOLS = {
    "local.ocr": Tool("browser", IMAGES),
    "document.read": Tool("ATOMS", ("pdf", *OFFICE, "txt", "csv", "tsv", "md", "json")),
    "scnet.general": Tool("SCNet", (*IMAGES, "pdf")),
    "vision.ocr": Tool("OpenRouter", (*IMAGES, "pdf")),
    "scnet.parse": Tool("SCNet", (*IMAGES, "pdf", *OFFICE), experimental=True),
    "scnet.convert": Tool("SCNet", (*IMAGES, "pdf"), experimental=True, outputs=("text", "docx", "pptx")),
}


def catalog(enabled):
    result = {}
    providers = {provider: enabled(provider) for provider in {"SCNet", "OpenRouter"}}
    for key, tool in TOOLS.items():
        remote = tool.provider not in {"browser", "ATOMS"}
        status = "disabled" if remote and not providers[tool.provider] else (
            "experimental" if tool.experimental else "configured" if remote else "available")
        result[key] = {"version": 1, "provider": tool.provider, "status": status,
                       "extensions": list(tool.extensions), "outputs": list(tool.outputs),
                       "requiresConfirmation": remote}
    return result


class DocumentRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    tool: Literal["scnet.general", "scnet.parse", "scnet.convert", "vision.ocr"]
    extension: str = Field(min_length=3, max_length=4)
    target: Literal["docx", "pptx"] | None = None
    confirmed: bool
    data: str = Field(min_length=4, max_length=4_194_304, repr=False)

    @model_validator(mode="after")
    def valid_choice(self):
        if (not self.confirmed or self.extension not in TOOLS[self.tool].extensions
                or (self.target is not None) != (self.tool == "scnet.convert")
                or (self.target == "pptx" and self.extension not in IMAGES)):
            raise ValueError("INVALID_DOCUMENT_CHOICE")
        return self

    def content(self):
        data = base64.b64decode(self.data, validate=True)
        if not data.startswith(SIGNATURE[self.extension]):
            raise ValueError("INVALID_DOCUMENT_FORMAT")
        return data


class DocumentService(Protocol):
    async def read(self, request: DocumentRequest, data: bytes) -> dict: ...
