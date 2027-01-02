"""Typed inputs for the shared PA. Browser hints never provide records or authority."""
from typing import Annotated, Literal

from pydantic import Field, PrivateAttr, model_validator

from .automation import Device
from .projects import BRIEF_LIMIT, PIP_EXCHANGES, PIP_REPLY_CHARS
from .sheets import Edit, Program, Strict


class ViewRef(Strict):
    id: str = Field(min_length=1, max_length=40)
    version: int = Field(ge=1)


class View(Strict):
    page: Literal["canvas", "home", "catalog", "proposal", "review", "journal", "browser", "workspace", "assistant", "agent"]
    discovery: bool = False
    workspaceDemo: Literal["invoice", "supplier"] | None = None
    history_run: bool = False
    saved: str | None = Field(default=None, pattern=r"^[a-f0-9-]{36}$")
    receipt: str | None = Field(default=None, pattern=r"^[a-f0-9-]{36}$")
    section: str = Field(default="", max_length=64)
    agent: str = Field(default="", max_length=1600)
    role: str = Field(default="", max_length=80)
    sample: str = Field(default="", max_length=1400)
    draft: ViewRef | None = None
    job: ViewRef | None = None
    batch: Literal["sample", "changed"] | None = None
    edit: Edit | None = None

    @model_validator(mode="after")
    def assistant_only(self):
        if self.workspaceDemo and self.page != "workspace":
            raise ValueError("Demo conversations are scoped to Workspace")
        if self.discovery and self.page != "assistant":
            raise ValueError("Discovery belongs to the assistant home")
        return self


class Discovery(Strict):
    """One question or a plain-language brief. Neither has authority to create a project."""
    stage: Literal["clarify", "ready"]
    choices: list[Annotated[str, Field(min_length=1, max_length=96)]] = Field(max_length=3)
    brief: str = Field(max_length=BRIEF_LIMIT)

    @model_validator(mode="after")
    def consistent(self):
        if self.stage == "clarify":
            if self.brief or len(set(c.casefold() for c in self.choices)) != len(self.choices):
                raise ValueError("Use distinct suggestions and withhold the brief while clarifying")
        elif not self.brief or self.choices:
            raise ValueError("A complete brief has no open choices")
        return self


class QueryTurn(Discovery):
    reply: str = Field(min_length=1, max_length=PIP_REPLY_CHARS)


# A prepared request lists every manual step, so it is longer than a typed message.
MESSAGE = BRIEF_LIMIT


class Exchange(Strict):
    user: str = Field(max_length=MESSAGE)
    assistant: str = Field(max_length=PIP_REPLY_CHARS)
    discovery: Discovery | None = None


class Reference(Strict):
    name: str = Field(min_length=1, max_length=180)
    text: str = Field(min_length=1, max_length=60_000)
    clipped: bool = False


class AnswerRef(Strict):
    conflictId: str = Field(pattern=r"^[a-f0-9]{64}$")
    evidenceDigest: str = Field(pattern=r"^[a-f0-9]{64}$")


class Chat(Strict):
    # Only derived inside ColumnReview. Never accepted from a caller or serialized into a saved agent.
    _statistics: list[dict] = PrivateAttr(default_factory=list)
    resolution: AnswerRef | None = None
    decision_version: Literal[2] | None = None
    browser: Literal["unknown", "connected", "recorded", "busy"] = "unknown"
    device: Device = Field(default_factory=Device)
    thread: str | None = Field(default=None, pattern=r"^[a-f0-9-]{36}$")
    references: list[Reference] = Field(default_factory=list, max_length=5)

    @model_validator(mode="after")
    def scope(self):
        if self.resolution and (not self.view.discovery or not self.thread):
            raise ValueError("INVALID_RESOLUTION")
        if self.references and (not self.view.discovery or sum(len(f.text) for f in self.references) > 120_000):
            raise ValueError("INVALID_CONTEXT")
        return self

    message: str = Field(min_length=1, max_length=MESSAGE)
    input_reports: bool = False
    locale: Literal["vi", "en"]
    view: View
    history: list[Exchange] = Field(default_factory=list, max_length=PIP_EXCHANGES)
    memory_summary: str = Field(default="", max_length=2400)
    preferences: list[str] = Field(default_factory=list, max_length=12)


class Adoption(Strict):
    ticket: str = Field(pattern=r"^[a-f0-9-]{36}$")


class Preview(Program):
    title: str = Field(min_length=1, max_length=86)
    intent: Literal["create", "revise"]


class Note(Strict):
    action: Literal["remember", "forget"]
    text: str = Field(min_length=1, max_length=160)
