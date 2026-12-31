"""Small, closed protocol for the opt-in microphone. No raw provider events from the browser."""
from typing import Annotated, Literal, Protocol

from pydantic import Field, TypeAdapter, model_validator

from factory.application.ports.teaching import Language
from factory.domain.sheets import Strict, ensure


class VoiceRequest(Strict):
    consent: Literal[True]
    locale: Language
    source: Literal["sheet", "tab"]
    screen: bool = False
    purpose: Literal["recorder", "query"] = "recorder"
    transport: Literal["socket", "webrtc", "hybrid"] = "socket"
    surface: Literal["browser", "window"] | None = None

    @model_validator(mode="after")
    def scope(self):
        ensure(self.purpose != "query" or (self.source == "tab" and not self.screen), "INVALID_QUERY")
        ensure(self.transport == "socket" or self.screen, "SCREEN_CONSENT_REQUIRED")
        ensure(self.screen == (self.surface is not None) and (not self.screen or self.source == "tab"),
               "SCREEN_CONSENT_REQUIRED")
        return self


class Hello(Strict):
    ticket: str = Field(pattern=r"^[A-Za-z0-9_-]{43}$")


class Question(Strict):
    skill: Literal["filter", "compute"]
    left: str = Field(pattern=r"^[a-zA-Z_][a-zA-Z0-9_.]{0,63}$")
    right: str = Field(pattern=r"^(-?\d{1,16}(\.\d{1,8})?|\$[a-zA-Z_][a-zA-Z0-9_.]{0,63})$")

    def choices(self):
        return [">", ">=", "<", "<=", "="] if self.skill == "filter" else ["-", "+", "*", "/"]


class Context(Strict):
    type: Literal["context"]
    revision: int = Field(ge=1, le=1000)
    table: str = Field(max_length=32)
    steps: list[Literal["filter", "compute", "group", "sort", "take", "unique", "join", "select"]] = Field(
        max_length=10)
    question: Question | None

    def check(self, catalog):
        ensure(self.table in catalog["tables"] and set(self.steps) <= catalog["skills"].keys(),
               "UNAVAILABLE_CONTEXT")
        if self.question:
            ensure(self.question.skill in catalog["skills"], "UNAVAILABLE_SKILL")
            ensure(self.question.skill != "filter" or not self.question.right.startswith("$"), "NOT_A_NUMBER")


class Truncate(Strict):
    type: Literal["truncate"]
    played: int = Field(ge=0, le=125000)
    id: str = Field(min_length=1, max_length=128)


class Finish(Strict):
    type: Literal["finish"]


control = TypeAdapter(Annotated[Context | Truncate | Finish, Field(discriminator="type")])


class Channel(Protocol):
    async def read(self) -> bytes | str | None: ...
    async def send(self, data: dict | bytes) -> None: ...


class Conversation(Protocol):
    async def run(self, request: VoiceRequest, catalog: dict, client: Channel) -> None: ...
