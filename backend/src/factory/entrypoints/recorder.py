"""Exposed only through the SSH-only recorder web build."""
from typing import Annotated, Literal
from uuid import UUID

from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import Field

from factory.application.ports.recorder import Turn
from factory.bootstrap import recorder_services
from factory.domain.invoices import Strict, Trace
from factory.sovereign.model_config import MODEL
from factory.sovereign.recorder import Conflict, ORDERS, RULE

app = FastAPI(openapi_url=None)
workshops, assistant = recorder_services()
Session = Annotated[UUID, Header(alias="X-Recorder-Session")]


class Revision(Strict):
    job_id: str | None = Field(default=None, max_length=40)
    version: int = Field(ge=0, le=10000)


class Proposal(Revision):
    trace: Trace


class Decide(Revision):
    action: Literal["CONFIRM", "PROPOSE", "TEST", "APPROVE", "APPLY"]


class Run(Revision):
    code: str = Field(max_length=12)
    billed: int | None = Field(default=None, ge=0, le=999999999999)


@app.middleware("http")
async def protect(request: Request, call_next):
    if request.method == "POST" and request.headers.get("content-type", "").split(";")[0] != "application/json":
        return JSONResponse({"detail": "JSON_REQUIRED"}, status_code=415)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(RequestValidationError)
@app.exception_handler(ValueError)
async def invalid(request, exc):
    return JSONResponse({"detail": "INVALID_INPUT"}, status_code=422)


@app.exception_handler(Conflict)
async def stale(request, exc):
    return JSONResponse({"detail": "REFRESH_REQUIRED"}, status_code=409)


@app.get("/healthy")
def health():
    return {"ok": True}


@app.get("/api/pa/context")
def context(session: Session):
    return {"orders": ORDERS, "policy": {"vi": RULE[5], "en": RULE[6]},
            "job": workshops.read(session), "model": MODEL}


@app.post("/api/pa/turn")
def turn(session: Session, body: Turn):
    try:
        response = assistant.reply(session, body, workshops.read(session))
    except Exception as exc:
        print("Advisor unavailable", type(exc).__name__)
        raise HTTPException(503, "ADVISOR_UNAVAILABLE") from None
    if response is None:
        raise HTTPException(429, "BUDGET_LIMIT")
    return response


@app.post("/api/pa/propose")
def propose(session: Session, body: Proposal):
    return workshops.change(session, body.job_id, body.version, trace=body.trace)


@app.post("/api/pa/advance")
def advance(session: Session, body: Decide):
    return workshops.change(session, **body.model_dump())


@app.post("/api/pa/run")
def run(session: Session, body: Run):
    return workshops.change(session, **body.model_dump())
