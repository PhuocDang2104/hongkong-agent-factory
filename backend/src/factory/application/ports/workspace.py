from typing import Protocol

from factory.domain.workspace import Plan, PlanInput


class Planner(Protocol):
    def plan(self, task: PlanInput, orders: list[dict]) -> tuple[Plan, dict]: ...
