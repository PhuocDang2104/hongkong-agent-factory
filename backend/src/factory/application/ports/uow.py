from typing import Protocol
from contextlib import AbstractContextManager
from .repositories import Repository


class UnitOfWork(Protocol):
    def __call__(self) -> AbstractContextManager[Repository]: ...
