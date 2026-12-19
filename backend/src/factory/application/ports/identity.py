from typing import Protocol


class IdentityPort(Protocol):
    def subject(self, claims: dict) -> str: ...
