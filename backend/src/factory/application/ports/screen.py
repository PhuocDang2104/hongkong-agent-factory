"""Bounded live screen events. The camera, desktop and arbitrary browser prompts are not inputs."""
from typing import Literal, Protocol

from pydantic import Field

from factory.application.ports.teaching import Frame
from factory.domain.sheets import Operation, Strict


class ScreenFrame(Frame):
    type: Literal["frame"]
    seq: int = Field(ge=1, le=32)
    jpeg: str = Field(min_length=128, max_length=330000)


class Reading(Strict):
    action: str = Field(max_length=180)
    table: str = Field(max_length=40)
    skill: str = Field(max_length=24)
    issue: Literal["none", "boundary", "calculation", "ordering", "lookup", "scope", "destination", "other"]
    subject: str = Field(max_length=64)
    value: str = Field(max_length=48)
    question: str = Field(max_length=190)


class DraftReading(Reading):
    correction: str = Field(max_length=164)
    steps: list[Operation] = Field(max_length=10)


class SpeechUpdate(Strict):
    type: Literal["speech"]
    speaker: Literal["user", "assistant"]
    text: str = Field(min_length=1, max_length=420)


class ScreenReader(Protocol):
    async def inspect(self, catalog: dict, locale: str, previous: ScreenFrame | None,
                      current: ScreenFrame, history: list[str], words: str) -> Reading: ...


class DraftReader(Protocol):
    async def draft(self, catalog: dict, locale: str, previous: ScreenFrame | None,
                    current: ScreenFrame, prior: list[dict], speech: list[dict]) -> DraftReading: ...


class ParallelObserver(Protocol):
    async def run(self, client, catalog: dict, locale: str) -> bool: ...
