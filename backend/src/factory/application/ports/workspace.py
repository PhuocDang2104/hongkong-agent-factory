from typing import Protocol

from factory.domain.sheets import Edit, Program
from factory.domain.workspace import Plan, PlanInput


class Planner(Protocol):
    def plan(self, task: PlanInput, orders: list[dict]) -> tuple[Plan, dict]: ...


class SampleRunner(Protocol):
    def run(self, catalog: dict, program: Program, edit: Edit) -> list[dict]: ...
