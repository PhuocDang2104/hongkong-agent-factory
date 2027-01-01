"""Receive bounded, client-reported results, never workflow commands or raw OTLP."""
from collections import deque
from contextlib import suppress
from threading import Lock
from time import monotonic
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Header, HTTPException, Request
from pydantic import Field

from factory.application import telemetry
from factory.application.ports.studio import NodeSkill, ReviewStep
from factory.domain.projects import RunIdentity
from factory.domain.sheets import Strict

router = APIRouter(prefix="/api/pa/learn/runtime")
Session = Annotated[UUID, Header(alias="X-Recorder-Session")]
Ref = Annotated[str, Field(pattern=r"^[a-f0-9]{32}$")]
Label = Annotated[str, Field(max_length=140)]
Rows = Annotated[list[Annotated[str, Field(max_length=4096)]], Field(max_length=100)]


class Links(Strict):
    runs: list[Ref] = Field(max_length=32)


class Step(Strict):
    node: Label
    skill: NodeSkill | Literal["source", "supplier", "recorded"]
    operator: ReviewStep | Literal["sheet", "gmail", "send", ""] = ""
    parents: list[Label] = Field(max_length=32)
    label: Label
    parameter: str = Field(max_length=1024)
    inputs: Rows
    outputs: Rows
    input_count: int = Field(ge=0, le=1000000)
    output_count: int = Field(ge=0, le=1000000)
    duration_us: int = Field(ge=0, le=3600000000)
    outcome: Literal["ok", "waiting", "error", "approved", "rejected"]
    truncated: bool


class RuntimeEvent(Strict):
    runtime: RunIdentity
    status: Literal["COMPLETED", "REVIEW", "REJECTED", "FAILED"]
    origin: Literal["canvas", "supplier", "recorder"] = "canvas"
    decision: Literal["approved", "rejected", ""] = ""
    private: bool
    steps: list[Step] = Field(min_length=1, max_length=64)


# Separate from the model budget: telemetry must never spend a user's generation quota.
_recent = deque()
_lock = Lock()


@router.post("/links")
def links(session: Session, request: Request, body: Links):
    sink = getattr(request.app.state, "tracing", None)
    index = getattr(sink, "links", None)
    if index:
        with suppress(Exception):
            return {"base": index.url, "capture": sink.capture_io, "links": index.lookup(body.runs)}
    return {"base": "", "capture": False, "links": {}}


@router.post("/report")
def report(session: Session, request: Request, body: RuntimeEvent):
    sink = getattr(request.app.state, "tracing", None)
    index = getattr(sink, "links", None)
    if not index:
        return {}
    with _lock:
        now = monotonic()
        while _recent and _recent[0][0] < now - 60:
            _recent.popleft()
        if len(_recent) >= 240 or sum(s == session for _, s in _recent) >= 60:
            raise HTTPException(429)
        _recent.append((now, session))
    runtime = body.runtime.model_dump()
    runtime["engine"] = "client." + body.origin
    if body.private:
        runtime["agent_name"] = ""
    status = {"COMPLETED": "ok", "REVIEW": "waiting", "REJECTED": "rejected", "FAILED": "error"}
    with telemetry.root(sink, "workflow.run", str(session), runtime=runtime, allow_io=not body.private,
                        resume=bool(body.decision) or body.origin == "supplier", step_count=len(body.steps),
                        payload={"source": body.origin, "decision": body.decision}) as record:
        for i, step in enumerate(body.steps):
            inputs = {"node": step.node, "label": step.label, "parents": step.parents, "parameter": step.parameter,
                      "rows": step.inputs, "truncated": step.truncated}
            name = step.operator if body.origin == "supplier" and step.operator else step.skill
            with telemetry.observe("node." + name, "tool", sequence=i, input_count=step.input_count,
                                   duration_us=step.duration_us, payload=inputs) as node:
                node.update(output_count=step.output_count, outcome=step.outcome,
                            payload={"rows": step.outputs, "truncated": step.truncated})
        record.update(outcome=status[body.status], payload={"status": body.status})
        trace = telemetry.trace_id()
    return {"trace": trace}
