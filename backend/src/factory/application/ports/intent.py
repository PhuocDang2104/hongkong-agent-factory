from typing import Literal, Protocol

Intent = Literal[
    "archive", "ai", "skills", "summary", "checklist", "email", "plan", "office", "builder", "reminder"
]


class IntentUnavailable(Exception):
    pass


class IntentClassifier(Protocol):
    async def classify(self, text: str) -> Intent: ...
