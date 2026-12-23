"""Scoped, short-lived LangGraph jobs for the SSH-only invoice demo."""
from collections import OrderedDict
from threading import Lock
from time import monotonic
from uuid import uuid4

from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import StateGraph
from langgraph.types import Command

from factory.acb import POLICIES, purchasing
from factory.domain.invoices import Trace, compile_invoice, execute_invoice, validate_invoice
from factory.domain.workflow import digest
from .builder import connect_departments
from .departments import BuildState, DepartmentAgent

ORDERS = purchasing()[2]
INVOICES = [{key: row[key] for key in ("code", "invoice", "vendor", "billed")} for row in ORDERS]
RULE = next(p for p in POLICIES if p[0] == "DC-04")
CODES = {row["code"] for row in ORDERS}
TRANSITIONS = {"CONFIRM": "CONFIRM", "PROPOSE": "PROPOSE", "BUILD": "TEST", "TESTED": "APPROVE"}


class Conflict(Exception):
    pass


def graph_for(events, checkpoint):
    """Use the production department runners, with demo-specific contracts and isolated checkpoints."""
    graph = StateGraph(BuildState)

    def add(name, **tasks):
        graph.add_node(name, DepartmentAgent(name, tasks, events, events))

    def test(state):
        if state["artifacts"]["Nova"]["value"] != state["compiled"]:
            raise Conflict
        return validate_invoice(state["compiled"], INVOICES, ORDERS)

    def release(state):
        if not state["artifacts"]["Zara"]["value"]["passed"] or (
            state["answer"]["decision"] != "APPROVE"
            or state["answer"]["digest"] != state["compiled"]["digest"]
        ):
            raise Conflict
        return {"digest": state["compiled"]["digest"], "policy": "DC-04@1", "mode": "sandbox"}

    add("product_business",
        Iris=lambda s: {"trace": s["job"]["trace"], "evidence": s["compiled"]["evidence"]},
        Ava=lambda s: {"requirement": s["artifacts"]["Iris"]["checksum"],
                       "cases": ["match", "missing_acceptance", "amount_mismatch", "duplicate_invoice"]})
    add("architecture",
        Owen=lambda s: {"keys": s["compiled"]["keys"], "columns": s["compiled"]["columns"]},
        Atlas=lambda s: {"decision": "COMPOSE", "contract": s["artifacts"]["Owen"]["checksum"],
                         "skills": s["compiled"]["skills"]})
    add("engineering", Mia=lambda s: {"columns": s["compiled"]["columns"], "scope": s["compiled"]["scope"]},
        Kai=lambda s: {"locks": s["artifacts"]["Atlas"]["value"]["skills"]}, Nova=lambda s: s["compiled"])
    add("quality_risk", Theo=test,
        Zara=lambda s: {"passed": s["artifacts"]["Theo"]["value"]["passed"]
                        and s["compiled"]["target"] == "sample_ledger", "external_writes": 0})
    add("operations", Jude=release)
    return connect_departments(graph, checkpoint)


class Job:
    def __init__(self, trace: Trace):
        self.start(trace.model_dump(), compile_invoice(trace), graph_for)

    def start(self, trace, spec, build_graph):
        self.id = str(uuid4())
        self.version = 1
        self.trace = trace
        self.spec = spec
        self.events = []
        self.lock = Lock()
        self.receipts = OrderedDict()
        self.result = None
        self.config = {"configurable": {"thread_id": self.id}}
        self.graph = build_graph(self, InMemorySaver())
        self.updated = monotonic()
        self.invoke({"job": {"id": self.id, "thread": self.id, "version": 1, "trace": self.trace},
                     "revise": False, "compiled": self.spec, "artifacts": {}})

    def event(self, job, role, status, artifact):
        if status == "DONE":
            self.events.append({"role": role, "artifact": artifact})

    def invoke(self, command):
        result = self.graph.invoke(command, self.config, durability="sync")
        self.artifacts = result["artifacts"]
        interrupts = result.get("__interrupt__", [])
        self.phase = interrupts[0].value["phase"] if interrupts else "APPROVED"
        if self.phase == "TESTED" and not self.artifacts["Zara"]["value"]["passed"]:
            self.phase = "BLOCKED"

    def view(self):
        return {"id": self.id, "version": self.version, "phase": self.phase,
                "spec": self.spec, "events": list(self.events), "trace": self.trace,
                "report": self.artifacts.get("Theo", {}).get("value"), "result": self.result}

    def advance(self, action):
        if action == "APPLY" and self.phase == "APPROVED":
            if self.artifacts["Jude"]["value"]["digest"] != self.spec["digest"]:
                raise Conflict
            self.phase = "APPLIED"
        elif TRANSITIONS.get(self.phase) == action:
            self.invoke(Command(resume={"decision": action, "digest": self.spec["digest"]},
                                update={"job": {"id": self.id, "thread": self.id, "version": self.version + 1,
                                                "trace": self.trace}}))
        else:
            raise Conflict
        self.version += 1
        self.result = None
        return self.view()

    def run(self, code, billed):
        if self.phase not in ("TESTED", "APPROVED", "APPLIED"):
            raise Conflict
        if code not in CODES and (code != "ALL" or billed is not None):
            raise ValueError("INVALID_SAMPLE")
        source = [r | {"billed": billed} if r["code"] == code and billed is not None else r for r in INVOICES]
        rows = [row for row in execute_invoice(self.spec, source, ORDERS) if code in ("ALL", row["code"])]
        return self.record(code, rows)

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
                job = Job(trace)
                self.jobs[session] = job
                if len(self.jobs) > 96:
                    self.jobs.popitem(last=False)
                return job.view()
            if job is None:
                raise Conflict
            if action:
                return job.advance(action)
            return job.run(code, billed)
