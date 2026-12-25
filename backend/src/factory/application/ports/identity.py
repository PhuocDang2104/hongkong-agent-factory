from typing import Protocol


class IdentityPort(Protocol):
    def subject(self, claims: dict) -> str: ...


class IdentityUnavailable(Exception):
    """The provider's signing keys cannot be read right now."""


class SignInProvider(Protocol):
    client_id: str

    async def verify(self, credential: str, nonce: str) -> tuple[str, str] | None: ...
