from typing import Protocol

from factory.domain.sheets import Edit, Program


class SampleRunner(Protocol):
    def run(self, catalog: dict, program: Program, edit: Edit) -> list[dict]: ...
