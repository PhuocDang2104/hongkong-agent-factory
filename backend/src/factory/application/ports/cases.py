from typing import Protocol
from factory.domain.cases import CaseSnapshot


class CaseSource(Protocol):
    def load(self, repo, ref: str, lock=False) -> CaseSnapshot: ...
    def list_due(self, repo, dataset) -> list[str]: ...
