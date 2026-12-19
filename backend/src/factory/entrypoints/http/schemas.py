from typing import Literal, Annotated
from pydantic import BaseModel, ConfigDict, Field
from factory.domain.events import Event

Name = Annotated[str, Field(min_length=1, max_length=80, pattern=r"^[\w .-]+$")]
Dataset = Literal["trade_hk", "loans", "invoices"]
Short = Annotated[str, Field(min_length=1, max_length=1600)]


class DTO(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Node(DTO):
    id: Name
    kind: Name
    config: dict = {}


class Edge(DTO):
    source: Name
    port: Name
    target: Name


class Graph(DTO):
    nodes: list[Node] = Field(max_length=20)
    edges: list[Edge] = Field(max_length=30)


class Create(DTO):
    name: Name
    template_id: Dataset | None = None
    graph: Graph | None = None


class Position(DTO):
    x: float
    y: float


class Save(DTO):
    base_version: int
    graph: Graph
    layout: dict[str, Position] = {}


class Deploy(DTO):
    version: int
    digest: str


class Start(DTO):
    deployment_id: Name
    dataset_id: Dataset


class Decision(DTO):
    draft_hash: str = Field(pattern="^[a-f0-9]{64}$")
    decision: Literal["approve", "return"]
    reason: str | None = Field(default=None, max_length=300)


class Edit(DTO):
    draft_hash: str
    body: Short


class Agent(DTO):
    name: Name
    desk_id: Literal["desk.cam", "desk.muc", "desk.bong", "desk.com"]


class OfferDecision(DTO):
    decision: Literal["approve", "reject", "revoke"]
    hours: int = Field(default=1, ge=1, le=8)


class Ask(DTO):
    text: Short
    run_id: Name
    scope_ref: Name
    case_version: int | None = None
    artifact_refs: list[Name] = Field(default=[], max_length=5)
    locale: str = "en-HK"


class Proposal(DTO):
    prompt: Short
    template_id: Dataset | None = None
    locale: str = "en-HK"
    confirmed: bool = False


class Preferences(DTO):
    locale: Literal["en-HK", "zh-Hant-HK"]
    view: Literal["pixel", "list", "three"]
    theme: Literal["harbour-day", "jade-classic", "neon-night", "blueprint"]
    motion: bool
    zoom: float = Field(ge=0.6, le=3)


class RunEvent(DTO):
    run_id: str
    seq: int
    kind: Event
    case_ref: str
    version: int | None = None
    reason: str | None = None
    from_desk: str | None = None
    to_desk: str | None = None
    approval_id: str | None = None
    receipt_id: str | None = None
    state: str | None = None
