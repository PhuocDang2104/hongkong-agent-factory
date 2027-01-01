"""Send evidence-bound sheet programs through Query and the Factory's actual build and run graphs."""
from uuid import uuid4

from factory.application.telemetry import observe, recording_io
from factory.domain.sheets import Edit, Operation, Program, Sheet, apply_step, compile_sheet, ensure, execute, read
from factory.domain.workflow import digest

from . import compiler, graphs
from .recorder import Conflict, Job
from .workspace import ledger_query, resolve, run_invoice


def replay_steps(program):
    """Only a full, unfiltered invoice computation has the same semantics as the Workspace demo."""
    if program.source != "orders" or not 1 <= len(program.steps) <= 2:
        return None
    step = program.steps[0]
    if step.skill != "compute":
        return None
    pair = step.args[:3]
    if pair not in (["billed", "-", "$amount"], ["amount", "-", "$billed"]):
        return None
    if len(program.steps) == 2:
        select = program.steps[1]
        if select.skill != "select" or set(select.args) != {"invoice", "code", "amount", "billed", step.args[-1]}:
            return None
    sign = "forward" if pair[0] == "billed" else "reverse"
    return ["read", "search", "lookup", "price", "invoice", "po", "billed", "amount", sign, "save"]


def compile_query(spec, catalog, *, workspace=True):
    """Typed Query input. Bind skills against the current graph again before every approval and run."""
    program = Program.model_validate(spec["program"])
    if compile_sheet(catalog, program) != spec:
        raise Conflict
    steps = replay_steps(program) if workspace else None
    nodes = [{"id": f"step{i}", **node} for i, node in enumerate(spec["nodes"])]
    nodes[-1]["id"] = "output"
    locks = [node["pin"] for node in nodes]
    if steps:
        query = ledger_query(steps)
        meta, _ = resolve(query)
        nodes[1]["release"] = meta["release"]
        nodes[1]["digest"] = meta["digest"]
        locks.append({"release": meta["release"], "digest": meta["digest"]})
    else:
        query = f"Read {program.source}. " + " → ".join(step.skill for step in program.steps) + " → sandbox"
    order = [n["id"] for n in nodes]
    edges = [compiler.edge(a, b) for a, b in zip(order, order[1:])]
    workflow = {"kind": "recording", "nodes": nodes, "edges": edges}
    return {"kind": "recording", "workflow": workflow, "order": order, "skill_lock": locks,
            "policy_version": "sandbox@1", "without_llm": True, "required_permissions": [],
            "decision_model": "sheet@1", "query": query}


def executable(compiled, catalog, edit=None):
    """Use the Factory graph runner with the sandbox's bounded table operators."""
    nodes = {n["id"]: n for n in compiled["workflow"]["nodes"]}
    parents = {e["target"]: e["source"] for e in compiled["workflow"]["edges"]}
    source = nodes[compiled["order"][0]]["args"][0]

    def run_step(release, key, values, snapshot):
        node, batch = nodes[key], snapshot["batch"]
        if node["skill"] == "read":
            sheet = read(catalog, source, batch)
            return (sheet.with_value(edit) if edit else sheet).view()
        sheet = Sheet(**values[parents[key]])
        if node["skill"] == "output":
            return sheet.view()
        if "release" in node:
            meta, graph = resolve(release["query"])
            ensure((meta["release"], meta["digest"]) == (node["release"], node["digest"]), "RELEASE_DRIFT")
            alias = node["args"][-1]
            # A batch is a projection over independent orders, never a sequence of ledger writes.
            rows = []
            for row in sheet.rows:
                msg = {k: row[k] for k in ("invoice", "code", "billed")}
                run = run_invoice(graph, meta, msg, sheet.rows, [], uuid4().hex)
                result = run["updates"].get("row")
                ensure(result, "RECONCILIATION_STOPPED")
                rows.append(row | {alias: result["delta"]})
            return Sheet(sheet.fields | {alias: "number"}, rows).view()
        step = Operation(skill=node["skill"], args=node["args"])
        return apply_step(catalog, source, sheet, step, batch).view()

    def traced_step(release, key, values, snapshot):
        # Instrument the real operator once, never replay a transformation for the trace.
        node = nodes[key]
        source_value = values.get(parents.get(key))
        payload = {"step": key, "arguments": node.get("args", []), "batch": snapshot["batch"],
                   "source": source, "table": source_value}
        with observe("table." + node["skill"], "tool", payload=payload) as record:
            result = run_step(release, key, values, snapshot)
            record.update(payload=result, output_count=len(result["rows"]))
            return result

    runner = traced_step if recording_io("factory.run") or recording_io("recorder.run") else run_step
    return graphs.compiled_graph(compiled, runner=runner).compile()


def test_program(spec: dict, catalog: dict, compiled: dict) -> dict:
    program = Program.model_validate(spec["program"])
    runtime = executable(compiled, catalog)
    sample = runtime.invoke({"source": {"batch": "sample"}})["result"]
    changed = runtime.invoke({"source": {"batch": "changed"}})["result"]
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


class RecordingQuery(Job):
    """An ephemeral project uses the same Iris through Jude nodes as on-prem Query."""

    def __init__(self, trace: dict, spec: dict, catalog: dict):
        self.catalog = catalog
        self.start(trace, spec, compile_query(spec, catalog), {"target": "sandbox", "bindings": spec["bindings"]},
                   trace.get("evidence", []))

    def contract(self):
        return {"sources": self.spec["bindings"], "paths": self.spec["paths"], "fields": self.spec["columns"]}

    def acceptance(self):
        return {"cases": ["sample", "changed"], "forbid": ["external writes"]}

    def verify_assembly(self, compiled):
        current = self.pin(self.spec, compile_query(self.spec, self.catalog))
        if self.spec["target"] != "sandbox" or current != compiled:
            raise Conflict

    def test(self, compiled):
        self.verify_assembly(compiled)
        return test_program(self.spec, self.catalog, compiled)

    def verify(self, catalog):
        try:
            current = compile_query(self.spec, catalog)
        except ValueError:
            raise Conflict from None
        if self.pin(self.spec, current) != self.compiled:
            raise Conflict
        self.catalog = catalog

    def view(self):
        result = super().view()
        node = self.compiled["workflow"]["nodes"][1]
        if "release" in node:
            steps = replay_steps(Program.model_validate(self.spec["program"]))
            meta, _ = resolve(self.compiled["query"])
            result["factory"] = meta | {"recipe": steps}
        return result

    def run_batch(self, batch: str, edit: Edit | None = None) -> dict:
        self.verify_run()
        graph = executable(self.compiled, self.catalog, edit)
        rows = graph.invoke({"source": {"batch": batch}})["result"]["rows"]
        return self.record(batch, rows, edit.model_dump() if edit else None)


class SheetWorkshop:
    def invoice(self, catalog, steps, message, pinned):
        meta, graph = resolve(ledger_query(steps))
        if pinned and (meta["release"] != pinned["release"] or meta["digest"] != pinned["digest"]):
            raise Conflict
        output = run_invoice(graph, meta, message.model_dump(), catalog["tables"]["orders"]["rows"], [], uuid4().hex)
        ensure("row" in output["updates"], "UNKNOWN_ORDER")
        return [output["updates"]["row"]]

    def execute(self, catalog: dict, program: Program, batch: str, edit: Edit | None) -> list[dict]:
        compiled = compile_query(compile_sheet(catalog, program), catalog)
        graph = executable(compiled, catalog, edit)
        return graph.invoke({"source": {"batch": batch}})["result"]["rows"]

    def build(self, trace: dict, spec: dict, catalog: dict) -> RecordingQuery:
        return RecordingQuery(trace, spec, catalog)
