from typing import Protocol


class RecognitionFailed(Exception):
    """The service failed or returned an unexpected response."""


class NoText(Exception):
    """The service completed without detecting any text."""


class Recognizer(Protocol):
    async def recognize(self, media_type: str, data: bytes) -> str: ...
