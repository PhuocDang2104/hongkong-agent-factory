"""Bounded data-only payloads for the shared, synthetic Studio. No executable artifacts."""

import json
import re
from typing import Annotated, Literal, Protocol
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, model_validator


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)


Key = Annotated[str, Field(pattern=r"^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$")]
Name = Annotated[str, Field(min_length=1, max_length=80)]
Content = Annotated[str, Field(max_length=65536)]
Action = Literal["sourcing", "banking", "signals", "digest", "summary", "report", "package"]
Native = Literal[
    "x", "facebook", "linkedin", "rss", "input", "extract", "parse", "merge", "filter", "unique",
    "limit", "vision", "analyze", "model", "stt", "tts", "conversationSummary", "ocr",
    "informationExtraction", "documentSummary", "vnSocial", "sentiment", "smartbotIn",
    "smartbotRag", "smartbotReply", "smartbotNotify",
]


class Rule(Model):
    op: Literal["unique", "upper", "lower", "sort", "clean", "email", "keep", "exclude", "limit"]
    value: str | None = None


class Recipe(Model):
    name: Name
    base: Native | None = None
    steps: list[Rule] = Field(max_length=8)


class Bundle(Model):
    name: Name
    skills: list[Native | Recipe] = Field(min_length=1, max_length=16)


class NodeData(Model):
    skill: Native | Literal["operation", "output", "recipe", "context"]
    recipe: Recipe | None = None
    label: str | None = None
    text: Content | None = None
    channel: Literal["Zalo", "Facebook", "Viber", "Telegram"] | None = None


class Position(Model):
    x: float
    y: float


class Node(Model):
    id: Key
    position: Position
    data: NodeData
    type: Literal["skill"]


class Edge(Model):
    id: str
    source: Key
    target: Key


class Graph(Model):
    nodes: list[Node] = Field(max_length=128)
    edges: list[Edge] = Field(max_length=512)

    @model_validator(mode="after")
    def connected_ids(self):
        ids = {n.id for n in self.nodes}
        if len(ids) != len(self.nodes) or any(e.source not in ids or e.target not in ids for e in self.edges):
            raise ValueError("Unknown node")
        if any(n.data.skill == "recipe" and not n.data.recipe for n in self.nodes):
            raise ValueError("Missing recipe")
        return self


class Column(Model):
    name: Name
    type: Literal["text", "number", "date", "status", "email", "note", "priority"]


class Definition(Model):
    title: Name
    fields: list[Column] = Field(min_length=1, max_length=64)
    layout: Literal["Table", "Board", "Calculator"]
    formula: Literal["Sum", "Product", "Difference", "Average", "Percentage"]
    accent: Literal["blue", "teal", "green", "orange", "purple", "red"]
    search: bool
    csv: bool
    summary: bool


class Revision(Model):
    spec: Definition
    request: Content
    started: float
    checkpoints: list[float] = Field(max_length=10)
    error: str | None = None


class Message(Model):
    role: Literal["You", "Query"]
    text: Content
    version: int = Field(ge=0)
    time: float


class Session(Model):
    id: Key
    messages: list[Message]
    versions: list[Revision]
    importedChat: bool | None = None
    kind: Literal["agent", "worker"] | None = None
    automatic: bool | None = None
    skills: list[Native | Recipe] | None = Field(None, max_length=16)
    deskSince: float | None = None


class Settings(Model):
    action: Action
    keywords: str = Field(max_length=160)
    source: Content
    next: Key | Literal[""]
    frequency: Literal["off", "daily", "hourly", "five"]
    clock: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")


class Desk(Model):
    edit: int = Field(ge=0)
    workflow: Graph | None = None
    settings: Settings
    due: int = Field(ge=0, le=8640000000000000)
    seen: list[str] = Field(max_length=300)


class Receipt(Model):
    at: int = Field(gt=0, le=8640000000000000)
    version: int = Field(gt=0)
    trigger: Name
    action: Action
    summary: Content
    lines: list[Content] = Field(max_length=1000)
    next: Key | Literal[""]
    status: Literal["COMPLETED", "FAILED"] = "COMPLETED"


class Run(Model):
    desk: Key
    receipt: Receipt


Row = Annotated[list[Annotated[str, Field(max_length=512)]], Field(min_length=1, max_length=65)]
Rows = TypeAdapter(Annotated[list[Row], Field(max_length=5000)])
kinds = {key: TypeAdapter(schema) for key, schema in {
    "session": Session, "flow": Graph, "desk": Desk, "layout": dict[Key, int],
    "recipes": list[Recipe], "sets": list[Bundle],
}.items()}


class Change(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: UUID
    base: int = Field(ge=0, strict=True)
    items: dict[str, dict | list] = Field(max_length=256)
    runs: list[Run] = Field(default_factory=list, max_length=128)

    @model_validator(mode="after")
    def validate_items(self):
        if not self.items and not self.runs:
            raise ValueError("Empty write")
        for key, body in self.items.items():
            if re.fullmatch(r"rows:[a-z0-9][a-z0-9_-]{0,99}:[1-9][0-9]{0,5}", key):
                Rows.validate_python(body, strict=True)
                continue
            kind, _, desk = key.partition(":")
            if kind not in kinds or (kind in {"session", "desk", "flow"}) != bool(desk):
                raise ValueError("Invalid item")
            if not re.fullmatch(r"[a-z]+(:[a-z0-9][a-z0-9_-]{0,99})?", key):
                raise ValueError("Bad key")
            obj = kinds[kind].validate_python(body, strict=True)
            if kind == "session" and (desk != obj.id or desk == "industry-radar"):
                raise ValueError("Mismatched agent")
        if len(json.dumps(self.model_dump(mode="json"), ensure_ascii=False).encode()) > 1_900_000:
            raise ValueError("Too large")
        return self


class Expired(Exception):
    pass


class Conflict(Exception):
    pass


class Capacity(Exception):
    pass


class StudioStore(Protocol):
    def issue(self, username: str, sandbox: UUID | None) -> str: ...
    def revoke(self, token: str) -> None: ...
    def read(self, username: str, token: str, since: int) -> dict | None: ...
    def commit(self, username: str, token: str, change: Change) -> int: ...
