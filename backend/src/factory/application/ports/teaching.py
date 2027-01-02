"""Typed boundaries for browser evidence, observations, and unprivileged model proposals."""
from base64 import b64decode
from typing import Annotated, Literal, Protocol

from pydantic import Field, model_validator

from factory.domain.live_values import DomAction
from factory.domain.sheets import Operation, Program, Strict, ensure

Language = Literal["vi", "en"]
Short = Annotated[str, Field(min_length=1, max_length=180)]
Reference = Annotated[str, Field(pattern=r"^[FAU][1-9][0-9]?$")]


class Revision(Strict):
    id: str | None = Field(default=None, max_length=40)
    version: int = Field(ge=0, le=10000)


class Frame(Strict):
    ms: int = Field(ge=0, le=120500)
    jpeg: str = Field(min_length=128, max_length=420000)

    @model_validator(mode="after")
    def validate_image(self):
        image = b64decode(self.jpeg, validate=True)
        ensure(image.startswith(b"\xff\xd8\xff") and image.endswith(b"\xff\xd9"), "EXPECTED_JPEG")
        return self


class Demo(Strict):
    locale: Language
    consent: Literal[True]
    previous: Revision
    revise: bool = False
    message: str = Field(default="", max_length=900)
    frames: list[Frame] = Field(default_factory=list, max_length=12)
    actions: Program | None = None
    live_draft: Program | None = None
    dom: list[DomAction] = Field(default_factory=list, max_length=80)

    @model_validator(mode="after")
    def check_trace(self):
        ensure(self.consent is True and (self.frames or self.actions or self.message), "EMPTY_INPUT")
        ensure(not self.live_draft or (self.frames and not self.actions and self.live_draft.steps),
               "DRAFT_REQUIRES_FRAMES")
        ensure(not self.revise or (self.previous.id and not self.frames and not self.actions), "NEW_MEDIA")
        ensure(all(a.ms < b.ms for a, b in zip(self.frames, self.frames[1:])), "FRAME_ORDER")
        ensure(not self.dom or (self.frames and not self.actions), "DOM_REQUIRES_FRAMES")
        ensure(all(event.seq == index for index, event in enumerate(self.dom, 1))
               and all(a.ms <= b.ms for a, b in zip(self.dom, self.dom[1:])), "DOM_ORDER")
        return self


class Observation(Strict):
    fact: str = Field(min_length=1, max_length=380)
    evidence: list[Reference] = Field(min_length=1, max_length=12)


class Findings(Strict):
    observations: list[Observation] = Field(max_length=14)
    unclear: list[Short] = Field(max_length=5)
    candidates: list[Short] = Field(max_length=8)


class ProposalHeader(Strict):
    state: Literal["ready", "clarify", "unsupported"]
    title: str = Field(max_length=86)
    reply: str = Field(min_length=1, max_length=750)
    choices: list[Short] = Field(max_length=3)
    source: str = Field(max_length=32)


class Suggestion(ProposalHeader):
    steps: list[Operation] = Field(max_length=10)
    evidence: list[list[Reference]] = Field(max_length=10)


class Audio(Strict):
    consent: Literal[True]
    locale: Language
    format: Literal["webm", "mp4", "ogg", "wav"]
    audio: str = Field(min_length=160, max_length=2400000)


class Speech(Strict):
    consent: Literal[True]
    locale: Language
    text: str = Field(min_length=1, max_length=750)


class Catalog(Protocol):
    def current(self) -> dict: ...


class Teacher(Protocol):
    def observe(self, context: dict, frames: list[Frame]) -> tuple[Findings, dict]: ...
    def plan(self, context: dict) -> tuple[Suggestion, dict]: ...


class Voice(Protocol):
    def listen(self, clip: Audio) -> dict: ...
    def speak(self, message: Speech) -> dict: ...


class Workshop(Protocol):
    def build(self, trace: dict, spec: dict, catalog: dict): ...
