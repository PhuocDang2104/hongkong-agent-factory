from typing import Literal, Protocol

from pydantic import Field

from factory.domain.invoices import Action, Scope, Sign, Strict


class Turn(Strict):
    text: str = Field(min_length=1, max_length=550)
    locale: Literal["vi", "en"]
    actions: list[Action] = Field(max_length=64)
    recent: list[str] = Field(max_length=3)
    step: Literal["ready", "map", "lookup", "calculate", "sign", "scope", "save", "review", "factory", "run"]
    live: Literal[True]


class Suggestion(Strict):
    reply: str = Field(min_length=1, max_length=900)
    sign: Sign | None
    scope: Scope | None


class Advisor(Protocol):
    def respond(self, context: dict) -> tuple[Suggestion, dict]: ...
