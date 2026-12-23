from collections.abc import Callable
from typing import Protocol


class ConversationalModel(Protocol):
    def reply(self, context: dict, invoke: Callable[[str, dict], dict]) -> str: ...
