from typing import Protocol
from uuid import UUID

from factory.domain.browser import Feed, Recipe
from factory.domain.direct_browser import BrowserTask, Proposal


class BrowserPlanner(Protocol):
    def propose(self, task: BrowserTask) -> Proposal: ...


class Sources(Protocol):
    def read(self, kind: Feed, *, sample_only: bool = False) -> tuple[list[dict], str, bool]: ...


class BrowserCompiler(Protocol):
    def resolve(self, recipe: Recipe, row: dict) -> list[str | None]: ...


class ApprovedResults(Protocol):
    def context(self, session: UUID) -> dict: ...
