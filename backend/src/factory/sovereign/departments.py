"""Factory agents own the shared working state. Worker names identify deliverables only."""

from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
import operator
from typing import Annotated, Protocol, TypedDict
from threading import Lock

from pydantic import BaseModel, Field

from factory.application.telemetry import isolated, observe
from factory.domain.workflow import digest


DEPARTMENTS = {
    "product_business": {"name": "Product & Business", "tasks": {
        "Iris": "RequirementSpec", "Ava": "AcceptanceSpec"}},
    "architecture": {"name": "Solution Architecture", "tasks": {
        "Owen": "DataContract", "Atlas": "BuildPlan"}},
    "engineering": {"name": "Software Engineering", "tasks": {
        "Mia": "UISpec", "Kai": "ToolSpec", "Nova": "WorkflowSpec"}},
    "quality_risk": {"name": "Quality & Risk", "tasks": {
        "Theo": "EvalReport", "Zara": "PolicyReport"}},
    "operations": {"name": "Platform Operations", "tasks": {"Jude": "ReleaseManifest"}},
}
OWNER = {role: key for key, dept in DEPARTMENTS.items() for role in dept["tasks"]}
OUTPUTS = {role: name for dept in DEPARTMENTS.values() for role, name in dept["tasks"].items()}


class BuildState(TypedDict, total=False):
    job: dict
    compiled: dict
    candidate: dict
    artifacts: Annotated[dict, operator.or_]
    answer: dict
    revise: bool


class Artifact(BaseModel):
    department: str
    context_id: str
    name: str = Field(min_length=4)
    version: int = Field(gt=0)
    value: dict = Field(min_length=1)
    checksum: str = Field(min_length=64, max_length=64)


class Events(Protocol):
    def event(self, job, role, status, artifact, /): ...


class CheckpointLock(Protocol):
    lock: Lock


@dataclass(frozen=True)
class DepartmentAgent:
    key: str
    tasks: dict[str, Callable[[BuildState], dict]]
    db: Events
    saver: CheckpointLock

    def __post_init__(self):
        if list(self.tasks) != list(DEPARTMENTS[self.key]["tasks"]):
            raise ValueError("Unexpected department tasks or order")

    def __call__(self, state: BuildState):
        with observe("assembly." + self.key, "agent"):
            return self.deliver(state)

    def deliver(self, state: BuildState):
        # One invocation-local context. Never modify the checkpoint or share mutable
        # memory across threads, tenants or jobs. Only completed departments hand off.
        job = state["job"]
        context = state | {"artifacts": dict(state["artifacts"])}
        context_id = digest({
            "department": self.key, "thread": job["thread"], "version": job["version"],
            "workflow": state["compiled"]["digest"],
            "inputs": {k: row["checksum"] for k, row in state["artifacts"].items()},
        })
        results = {}

        def record(role, value):
            result = Artifact(department=self.key, context_id=context_id, name=OUTPUTS[role],
                              version=job["version"], value=value, checksum=digest(value))
            context["artifacts"][role] = results[role] = result.model_dump()
            self.db.event(job["id"], role, "DONE", OUTPUTS[role])

        # PostgresSaver writes in the background on this same transaction. Only
        # Engineering has independent, pure tasks. Join before publishing any output.
        with self.saver.lock:
            if self.key == "engineering":
                for role in self.tasks:
                    self.db.event(job["id"], role, "RUNNING", OUTPUTS[role])
                with ThreadPoolExecutor(max_workers=len(self.tasks)) as pool:
                    values = list(pool.map(isolated(lambda task: task(context)), self.tasks.values()))
                for role, value in zip(self.tasks, values, strict=True):
                    record(role, value)
            else:
                for role, task in self.tasks.items():
                    self.db.event(job["id"], role, "RUNNING", OUTPUTS[role])
                    record(role, task(context))
        return {"artifacts": results}
