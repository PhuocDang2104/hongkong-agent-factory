"""Compile typed skill steps into LangGraph, with the Factory's existing review pauses."""
from typing import TypedDict

from langgraph.graph import END, START, StateGraph

from factory.domain.sheets import Edit, Program, Sheet, apply_step, compile_sheet, execute, read
from factory.domain.workflow import digest

from .builder import connect_departments
from .departments import BuildState, DepartmentAgent
from .recorder import Conflict, Job


class SheetState(TypedDict):
    batch: str
    sheet: dict


def executable(program: Program, catalog: dict, edit: Edit | None = None):
    graph = StateGraph(SheetState)

    def source(state):
        sheet = read(catalog, program.source, state["batch"])
        return {"sheet": (sheet.with_value(edit) if edit else sheet).view()}

    graph.add_node("read", source)
    graph.add_edge(START, "read")
    previous = "read"

    def operator(step):
        def apply(state):
            sheet = apply_step(catalog, program.source, Sheet(**state["sheet"]), step, state["batch"])
            return {"sheet": sheet.view()}
        return apply

    for index, step in enumerate(program.steps, 1):
        name = f"{index}_{step.skill}"
        graph.add_node(name, operator(step))
        graph.add_edge(previous, name)
        previous = name
    graph.add_node("output", lambda s: {"sheet": s["sheet"]})
    graph.add_edge(previous, "output")
    graph.add_edge("output", END)
    return graph.compile()


def test_program(spec: dict, catalog: dict) -> dict:
    program = Program.model_validate(spec["program"])
    runtime = executable(program, catalog)
    sample = runtime.invoke({"batch": "sample"})["sheet"]
    changed = runtime.invoke({"batch": "changed"})["sheet"]
    checks = {
        "pins": compile_sheet(catalog, program) == spec,
        "replay": sample == execute(catalog, program).view(),
        "changed": changed == execute(catalog, program, "changed").view(),
        "schema": sample["fields"] == changed["fields"] == spec["columns"],
        "read_only": spec["target"] == "sandbox",
    }
    return {"passed": all(checks.values()), "checks": checks, "rows": sample["rows"],
            "inputs": {batch: read(catalog, program.source, batch).view() for batch in ("sample", "changed")},
            "changed": changed["rows"], "digest": digest([sample, changed])}


def departments(events, checkpoint):
    graph = StateGraph(BuildState)

    def add(name, **tasks):
        graph.add_node(name, DepartmentAgent(name, tasks, events, events))

    def test(state):
        if state["artifacts"]["Nova"]["value"] != state["compiled"]:
            raise Conflict
        return test_program(state["compiled"], events.catalog)

    def release(state):
        spec = state["compiled"]
        if (not state["artifacts"]["Zara"]["value"]["passed"]
                or state["answer"] != {"decision": "APPROVE", "digest": spec["digest"]}):
            raise Conflict
        return {"digest": spec["digest"], "mode": "sandbox", "tests": state["artifacts"]["Theo"]["checksum"]}

    add("product_business", Iris=lambda s: {"demonstration": s["job"]["trace"]},
        Ava=lambda s: {"requirements": s["artifacts"]["Iris"]["checksum"], "batches": ["sample", "changed"]})
    add("architecture", Owen=lambda s: {"sources": s["compiled"]["bindings"], "paths": s["compiled"]["paths"]},
        Atlas=lambda s: {"decision": "COMPOSE", "nodes": s["compiled"]["nodes"],
                         "contract": s["artifacts"]["Owen"]["checksum"]})
    add("engineering", Mia=lambda s: {"columns": s["compiled"]["columns"], "target": s["compiled"]["target"]},
        Kai=lambda s: {"pins": [n["pin"] for n in s["artifacts"]["Atlas"]["value"]["nodes"]]},
        Nova=lambda s: s["compiled"])
    add("quality_risk", Theo=test,
        Zara=lambda s: {"passed": s["artifacts"]["Theo"]["value"]["passed"]
                        and s["compiled"]["target"] == "sandbox", "external_writes": 0})
    add("operations", Jude=release)
    return connect_departments(graph, checkpoint)


class TaughtJob(Job):
    def __init__(self, trace: dict, spec: dict, catalog: dict):
        self.catalog = catalog
        self.start(trace, spec, departments)

    def verify(self, catalog):
        try:
            current = compile_sheet(catalog, Program.model_validate(self.spec["program"]))
        except ValueError:
            raise Conflict from None
        if self.spec != current:
            raise Conflict
        self.catalog = catalog

    def run_batch(self, batch: str, edit: Edit | None = None) -> dict:
        if self.phase not in ("TESTED", "APPROVED", "APPLIED"):
            raise Conflict
        program = Program.model_validate(self.spec["program"])
        rows = executable(program, self.catalog, edit).invoke({"batch": batch})["sheet"]["rows"]
        return self.record(batch, rows, edit.model_dump() if edit else None)


class SheetWorkshop:
    def execute(self, catalog: dict, program: Program, batch: str, edit: Edit | None) -> list[dict]:
        return executable(program, catalog, edit).invoke({"batch": batch})["sheet"]["rows"]

    def run(self, catalog: dict, program: Program, edit: Edit) -> list[dict]:
        return self.execute(catalog, program, "sample", edit)

    def build(self, trace: dict, spec: dict, catalog: dict) -> TaughtJob:
        return TaughtJob(trace, spec, catalog)
