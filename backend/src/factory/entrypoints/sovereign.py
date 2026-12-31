"""Extend the same studio application on the isolated SSH socket only."""

import json
import time
from typing import Annotated, Literal

from fastapi import APIRouter, Header, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response, StreamingResponse
from pydantic import BaseModel, ConfigDict, Field

from factory.bootstrap import studio_generation
from factory.domain.errors import Rejected, require
from factory.sovereign import builder, catalog, knowledge, runtime
from factory.sovereign.db import ACTOR, transaction
from factory.sovereign.departments import DEPARTMENTS, OWNER
from factory.sovereign.model import assist
from .atomix import create_studio

app = create_studio()

router = APIRouter(prefix="/api/v1")
generation = studio_generation()


@app.middleware("http")
async def protected_socket(request: Request, call_next):
    if request.headers.get("x-atoms-actor") != ACTOR["user"]:
        return JSONResponse({"detail": "AUTH_REQUIRED"}, 403)
    if request.method not in ("GET", "HEAD"):
        if request.headers.get("content-type", "").split(";")[0] != "application/json":
            return JSONResponse({"detail": "JSON_REQUIRED"}, 415)
    try:
        response = await call_next(request)
    except Exception as exc:
        # Never forward or log payloads, provider messages, DSNs or SQL parameters.
        print("Studio unavailable", type(exc).__name__)
        return JSONResponse({"detail": "SERVICE_UNAVAILABLE"}, 503)
    response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(RequestValidationError)
async def invalid(request, exc):
    return JSONResponse({"detail": "INVALID_INPUT"}, status_code=422)


@app.exception_handler(Rejected)
async def rejected(request, exc):
    return JSONResponse({"detail": exc.code, "node": exc.node}, status_code=exc.status)


class Payload(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class Version(Payload):
    version: int = Field(ge=1)


class Proposal(Payload):
    command: Literal["CREATE_TOOL"] = "CREATE_TOOL"
    query: str = Field(min_length=1, max_length=1600)
    kind: Literal["tracker", "nudger", "documents", "web", "ledger"] | None = None
    observations: list[Annotated[str, Field(max_length=600)]] = Field(default_factory=list, max_length=30)
    without_llm: bool = False
    offline: bool = False
    live: bool = False


class Decide(Version):
    decision: Literal["CONFIRM", "PROPOSE", "APPROVE", "REJECT"]


class Revision(Payload):
    workflow: dict | None = None
    query: str | None = Field(None, max_length=1000)
    preview: bool = False


class Desk(Payload):
    action: Literal["DETACH", "ROLLBACK", "SCHEDULE", "HANDOFF"]
    schedule: str | None = Field(None, pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")
    timezone: str | None = Field(None, max_length=64)
    release_id: str | None = None
    next_desk_id: str | None = None


class Run(Payload):
    desk_id: str
    live: bool = False
    idempotency_key: str = Field(min_length=8, max_length=120)
    scenario: Literal["default", "no_change", "b_offline", "conflict"] = "default"


class Review(Payload):
    decision: Literal["APPROVE", "REJECT", "EDIT", "DEFER"]
    body: str | None = Field(None, min_length=1, max_length=4000)
    target: str | None = Field(None, max_length=180)


class Copy(Payload):
    skill: str
    title: str
    config: dict


def task_event(row):
    return row | {"department": OWNER.get(row["role"])}


@router.get("/workspace")
def workspace():
    with transaction(ACTOR, write=False) as db:
        denied = {row["tool"] for row in db.conn.execute("SELECT tool FROM kg_deny")}
        jobs = [j for j in db.all("job", 100) if not any(
            lock["tool"] in denied for lock in j["artifacts"].get("Kai", {}).get("value", {}).get("locks", []))]
        desks = db.all("desk")
        visible = {r["id"] for d in desks for r in d["releases"]
                   if not denied or not knowledge.release_blocked(db.conn, db.scope, r["id"])}
        runs = db.recent_runs(visible)
        tickets = [a for a in db.all("approval", 300) if a["release_id"] in visible]
        return {"jobs": jobs, "desks": desks, "runs": runs, "approvals": tickets,
                "receipts": [db.get("receipt", t["id"]) for t in tickets if t["status"] == "SENT"],
                "departments": DEPARTMENTS, "events": [task_event(e) for e in db.events()],
                "gateway": generation.status(),
                "skills": [c for c in db.all("skill") if c["tool"] not in denied],
                "catalog": [c for c in catalog.catalog() if c["tool"] not in denied]}


@router.get("/jobs/{key}/events")
def events(key: str, last_event_id: Annotated[int, Header()] = 0):
    with transaction(ACTOR, write=False) as db:
        db.get("job", key)

    def stream():
        cursor = last_event_id
        for i in range(40):
            with transaction(ACTOR, write=False) as reader:
                batch = reader.events(key, cursor)
            for row in batch:
                cursor = row["id"]
                yield f"id: {cursor}\ndata: {json.dumps(task_event(row))}\n\n"
            if i % 10 == 0:
                yield ": heartbeat\n\n"
            time.sleep(0.8)
    return StreamingResponse(stream(), media_type="text/event-stream", headers={"X-Accel-Buffering": "no"})


@router.post("/proposals")
def propose(body: Proposal):
    with transaction(ACTOR) as db:
        return builder.propose(db, generation, **body.model_dump(exclude={"command"}))


@router.post("/jobs/{key}/decisions")
def decide(key: str, body: Decide):
    with transaction(ACTOR) as db:
        return builder.decide(db, key, gateway=generation, **body.model_dump())


@router.put("/workflows/{key}/draft")
def revise(key: str, body: Revision, if_match: Annotated[str, Header()]):
    version = if_match.strip('"')
    require(version.isdecimal() and len(version) <= 9, "INVALID_VERSION", 412)
    with transaction(ACTOR) as db:
        return builder.revise(db, key, int(version), **body.model_dump())


@router.post("/workflows/{key}/tests")
def sandbox(key: str, body: Version):
    with transaction(ACTOR) as db:
        return builder.decide(db, key, body.version, "TEST", gateway=generation)


@router.post("/workflows/{key}/deploy")
def deploy(key: str, body: Version):
    with transaction(ACTOR) as db:
        return builder.deploy(db, key, body.version)


@router.post("/desks/{key}")
def configure(key: str, body: Desk):
    with transaction(ACTOR) as db:
        return runtime.configure(db, key, **body.model_dump())


@router.post("/runs")
def run(body: Run):
    with transaction(ACTOR) as db:
        return runtime.run(db, gateway=generation, **body.model_dump())


class Assistance(Payload):
    query: str = Field(min_length=1, max_length=1024)
    action: Literal["personal_assistant", "document", "graphrag"]
    live: Literal[True]


@router.post("/assist")
def assistant(body: Assistance):
    with transaction(ACTOR, write=False) as db:
        return assist(db, generation, body.query, body.action)


@router.post("/approvals/{key}/decisions")
def resolve(key: str, body: Review):
    with transaction(ACTOR) as db:
        ticket = runtime.resolve(db, key, **body.model_dump())
    require(ticket["status"] != "STALE_ACTION", "STALE_ACTION", 409)
    return ticket


@router.post("/skills/derive")
def derive(body: Copy):
    with transaction(ACTOR) as db:
        require(not any(c["skill"] == body.skill and knowledge.revoked(db.conn, db.scope, c["tool"])
                        for c in catalog.catalog()), "REVOKED")
        preset = catalog.derive(db, **body.model_dump())
        knowledge.index_preset(db.conn, db.scope, preset)
        return preset


@router.get("/graph")
def graph(focus: str = "", depth: int = 2, kind: str = "", q: str = "", offset: int = 0, limit: int = 80):
    with transaction(ACTOR, write=False) as db:
        return knowledge.graph(db.conn, db.scope, focus, depth, kind, q, offset, limit)


@router.get("/knowledge")
def lookup(q: Annotated[str, Query(min_length=1, max_length=1024)],
           mode: Literal["keyword", "hybrid", "kg", "graphrag"] = "hybrid"):
    with transaction(ACTOR, write=False) as db:
        return {"results": knowledge.search(db.conn, db.scope, q, mode=mode)}


@router.get("/knowledge/files/{key}")
def artifact(key: str):
    with transaction(ACTOR, write=False) as db:
        body = knowledge.artifact(db.conn, db.scope, key)
        require(body is not None, "NOT_FOUND", 404)
        return Response(body, media_type="text/plain", headers={"Content-Disposition": "attachment"})


app.include_router(router)
