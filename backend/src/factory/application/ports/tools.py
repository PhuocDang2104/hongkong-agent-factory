from typing import Protocol


class ToolPort(Protocol):
    def invoke(self, name: str, fields: list[str]) -> list[str]: ...
