from typing import Protocol


class ModelPort(Protocol):
    def interpret(self, purpose: str, text: str) -> dict: ...
