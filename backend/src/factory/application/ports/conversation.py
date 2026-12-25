from collections.abc import Callable
from typing import Protocol


class RequirementAssessor(Protocol):
    def assess(self, context: dict, candidate: dict) -> dict: ...


class ConversationalModel(Protocol):
    def reply(self, context: dict, invoke: Callable[[str, dict], dict]) -> str: ...
