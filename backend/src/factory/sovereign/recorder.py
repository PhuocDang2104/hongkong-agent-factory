"""Session-scoped Factory projects with in-memory checkpoints and no external writes."""
from collections import OrderedDict
from threading import Lock
from time import monotonic
from uuid import uuid4

from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import Command

from factory.acb import POLICIES, purchasing
from factory.application.telemetry import observe
from factory.domain.invoices import Trace, compile_invoice, execute_invoice, validate_invoice
from factory.domain.workflow import digest
from . import builder, compiler
from .workspace import invoice_query, resolve, run_invoice

ORDERS = purchasing()[2]
INVOICES = [{key: row[key] for key in ("code", "invoice", "vendor", "billed")} for row in ORDERS]
RULE = next(p for p in POLICIES if p[0] == "DC-04")
CODES = {row["code"] for row in ORDERS}
TRANSITIONS = {"CONFIRM": "CONFIRM", "PROPOSE": "PROPOSE", "BUILD": "TEST", "TESTED": "APPROVE"}


class Conflict(Exception):
    pass


class Job:
    """Ephemeral Query project. Only the checkpoint and sandbox contracts differ from Enterprise."""

    @staticmethod
    def pin(spec, compiled):
        return compiled | {"digest": digest([spec["digest"], compiled])}

    def start(self, trace, spec, compiled, persona, observations):
        self.compiled = self.pin(spec, compiled)
        self.request = {"kind": compiled["kind"], "query": compiled["query"], "persona": persona,
                        "observations": observations}
        self.id = str(uuid4())
        self.version = 1
        self.trace = trace
        self.spec = spec
        self.events = []
        self.lock = Lock()
        self.receipts = OrderedDict()
        self.result = None
        self.config = {"configurable": {"thread_id": self.id}}
        self.graph = builder.build_graph(self, recording=self, checkpoint=InMemorySaver())
        self.updated = monotonic()
        self.invoke({"job": self._job(1), "revise": False, "compiled": self.compiled, "artifacts": {}})

    def plan(self, state):
        return {"decision": "COMPOSE", "nodes": state["compiled"]["workflow"]["nodes"],
                "contract": state["artifacts"]["Owen"]["value"], "acceptance": state["artifacts"]["Ava"]["value"]}

    def _job(self, version):
        return self.request | {"id": self.id, "thread": self.id, "version": version, "trace": self.trace}

    def event(self, job, role, status, artifact):
        if status == "DONE":
            self.events.append({"role": role, "artifact": artifact})

    def invoke(self, command):
        with observe("factory.assembly", "chain") as record:
            result = self.graph.invoke(command, self.config, durability="sync")
            self.artifacts = result["artifacts"]
            interrupts = result.get("__interrupt__", [])
            self.phase = interrupts[0].value["phase"] if interrupts else "APPROVED"
            if self.phase == "TESTED" and self.artifacts["Zara"]["value"]["decision"] != "ALLOW":
                self.phase = "BLOCKED"
            record.update(phase=self.phase, outcome="blocked" if self.phase == "BLOCKED" else
                          "waiting" if interrupts else "ok")

    def view(self):
        return {"id": self.id, "version": self.version, "phase": self.phase,
                "spec": self.spec, "query": self.compiled["query"], "events": list(self.events), "trace": self.trace,
                "report": self.artifacts.get("Theo", {}).get("value"), "result": self.result}

    def verify_run(self):
        if self.phase not in ("TESTED", "APPROVED", "APPLIED"):
            raise Conflict
        self.verify_assembly(self.compiled)
        if (self.artifacts["Nova"]["value"] != self.compiled["workflow"]
                or not self.artifacts["Theo"]["value"]["passed"]
                or self.artifacts["Zara"]["value"]["decision"] != "ALLOW"):
            raise Conflict
        if self.phase in ("APPROVED", "APPLIED"):
            manifest = self.artifacts["Jude"]["value"]
            if (manifest["digest"] != self.compiled["digest"] or manifest["skill_lock"] != self.compiled["skill_lock"]
                    or any(digest(self.artifacts[k]["value"]) != manifest["checksums"][k]
                           for k in ("Nova", "Theo", "Zara"))):
                raise Conflict

    def advance(self, action):
        if action == "APPLY" and self.phase == "APPROVED":
            self.verify_run()
            self.phase = "APPLIED"
        elif TRANSITIONS.get(self.phase) == action:
            self.invoke(Command(resume={"decision": action, "digest": self.compiled["digest"]},
                                update={"job": self._job(self.version + 1)}))
        else:
            raise Conflict
        self.version += 1
        self.result = None
        return self.view()

    def record(self, code, rows, edit=None):
        stored = self.phase == "APPLIED"
        key = digest([self.id, code, rows, edit])
        repeated = key in self.receipts
        if stored and not repeated:
            self.receipts[key] = str(uuid4())
            if len(self.receipts) > 128:
                self.receipts.popitem(last=False)
        # Each view replaces the workbook projection, it never appends another copy on retry.
        self.result = {"code": code, "rows": rows, "receipt": self.receipts.get(key), "repeat": repeated}
        if edit is not None:
            self.result["edit"] = edit
        return self.view()


class InvoiceQuery(Job):
    """The guided exercise adds DC-04 checks to the same invoice calculation as Workspace."""
    def __init__(self, trace: Trace):
        spec = compile_invoice(trace)
        query = invoice_query(spec["sign"] == "po_minus_invoice")
        self.meta, self.runner = resolve(query)
        nodes = [{"id": "invoice", "release": self.meta["release"], "digest": self.meta["digest"]},
                 {"id": "output", "policy": spec["policy"], "scope": spec["scope"]}]
        workflow = {"nodes": nodes, "edges": [compiler.edge("invoice", "output")]}
        compiled = {"workflow": workflow, "query": query, "kind": spec["kind"],
                    "skill_lock": [nodes[0], {"policy": spec["policy"]}], "policy_version": spec["policy"],
                    "decision_model": spec["policy"], "required_permissions": [], "without_llm": True}
        self.start(trace.model_dump(), spec, compiled, {"target": spec["target"], "scope": spec["scope"]},
                   spec["evidence"])

    def contract(self):
        return {"sources": self.spec["keys"], "fields": self.spec["columns"]}

    def acceptance(self):
        return {"cases": ["match", "missing_acceptance", "amount_mismatch", "duplicate_invoice"]}

    def verify_assembly(self, compiled):
        if (compiled != self.compiled or self.spec["target"] != "sample_ledger"
                or compile_invoice(Trace.model_validate(self.trace)) != self.spec):
            raise Conflict

    def calculate(self, invoice, orders):
        message = {k: invoice[k] for k in ("invoice", "code", "billed")}
        result = run_invoice(self.runner, self.meta, message, orders, [], uuid4().hex)
        if not result["updates"].get("row"):
            raise Conflict
        return result["updates"]["row"]["delta"]

    def test(self, compiled):
        self.verify_assembly(compiled)
        report = validate_invoice(self.spec, INVOICES, ORDERS)
        actual = execute_invoice(self.spec, INVOICES, ORDERS, calculate=self.calculate)
        return report | {"passed": report["passed"] and actual == report["rows"], "rows": actual}

    def view(self):
        return super().view() | {"factory": {"release": self.meta["release"], "digest": self.meta["digest"]}}

    def run(self, code, billed):
        self.verify_run()
        if code not in CODES and (code != "ALL" or billed is not None):
            raise ValueError("INVALID_SAMPLE")
        source = [r | {"billed": billed} if r["code"] == code and billed is not None else r for r in INVOICES]
        rows = [row for row in execute_invoice(self.spec, source, ORDERS, calculate=self.calculate)
                if code in ("ALL", row["code"])]
        return self.record(code, rows)


class Workshops:
    """One process. Compare and swap the workspace under one lock. Never hold it during model I/O."""
    def __init__(self):
        self.jobs = OrderedDict()
        self.lock = Lock()

    def current(self, session):
        while self.jobs and next(iter(self.jobs.values())).updated < monotonic() - 6 * 3600:
            self.jobs.popitem(last=False)
        job = self.jobs.get(session)
        if job:
            job.updated = monotonic()
            self.jobs.move_to_end(session)
        return job

    def read(self, session):
        with self.lock:
            job = self.current(session)
            return job.view() if job else None

    def change(self, session, job_id, version, *, trace=None, action=None, code=None, billed=None):
        with self.lock:
            job = self.current(session)
            if trace is not None and job and trace.model_dump() == job.trace:
                return job.view()
            if (job_id, version) != ((job.id, job.version) if job else (None, 0)):
                raise Conflict
            if trace is not None:
                job = InvoiceQuery(trace)
                self.jobs[session] = job
                if len(self.jobs) > 96:
                    self.jobs.popitem(last=False)
                return job.view()
            if job is None:
                raise Conflict
            if action:
                return job.advance(action)
            return job.run(code, billed)
