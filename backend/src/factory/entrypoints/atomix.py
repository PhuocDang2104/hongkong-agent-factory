"""Synthetic Studio data, isolated from the trade API."""

import asyncio
from contextlib import asynccontextmanager, suppress
import logging
import os
from pathlib import Path
import re

from fastapi import APIRouter, FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy import URL, create_engine, text
from sqlalchemy.exc import SQLAlchemyError

from factory.acb_publication import banking_rss, signals_html
from factory.application.ports.studio import Capacity, Conflict, Expired
from factory.entrypoints.shared import router
from factory.bfsi import LIBRARIES, projection


class Room(BaseModel):
    id: str
    name: str
    responsibility: str


class Agent(BaseModel):
    id: str
    name: str
    role: str
    room: str


class Task(BaseModel):
    id: str
    agent: str
    title: str
    artifact: str
    detail: str
    start: int
    end: int


class Office(BaseModel):
    schema_version: int
    project: str
    started: float
    now: float
    duration: int
    rooms: list[Room]
    agents: list[Agent]
    tasks: list[Task]
    bank: dict[str, list[dict]] | None = None


async def supplier_schedule(studio):
    while True:
        try:
            await asyncio.to_thread(studio.tick)
        except Exception as error:
            logging.getLogger(__name__).warning("Supplier schedule tick failed (%s)", type(error).__name__)
        await asyncio.sleep(60)


@asynccontextmanager
async def pool(app: FastAPI):
    url = URL.create(
        "postgresql+psycopg",
        username="studio_reader",
        password=Path("/run/secrets/reader").read_text().strip(),
        host="db",
        database="studio",
    )
    engine = create_engine(
        url,
        pool_pre_ping=True,
        pool_size=4,
        max_overflow=2,
        pool_timeout=3,
        connect_args={"connect_timeout": 3},
    )
    app.state.engine = engine
    editor = None
    schedule = None
    credential = Path("/run/secrets/editor")
    try:
        if credential.is_file():
            from factory.bootstrap import google_sign_in, notice_board, shared_studio, workflow_advisor
            editor = create_engine(url.set(username="studio_editor", password=credential.read_text().strip()),
                                   pool_pre_ping=True, pool_size=4, max_overflow=3, pool_timeout=4,
                                   hide_parameters=True, connect_args={"connect_timeout": 3})
            app.state.studio = shared_studio(editor)
            app.state.advisor = workflow_advisor()
            app.state.notice_board = notice_board()
            app.state.google = google_sign_in()
            schedule = asyncio.create_task(supplier_schedule(app.state.studio))
        yield
    finally:
        if schedule is not None:
            schedule.cancel()
            with suppress(asyncio.CancelledError):
                await schedule
        if editor is not None:
            editor.dispose()
        engine.dispose()


office_routes = APIRouter()


async def studio_error(request: Request, exc: Exception):
    code = {Expired: 401, Conflict: 409, Capacity: 413, RequestValidationError: 422}.get(type(exc), 503)
    return JSONResponse({"status": code}, status_code=code, headers={"Cache-Control": "no-store"})


@office_routes.get("/api/v1/office", response_model_exclude_none=True)
def office(request: Request, response: Response, workspace: str = "", role: str = "procurement") -> Office:
    response.headers["Cache-Control"] = "no-store"
    try:
        with request.app.state.engine.connect() as connection:
            query = "SELECT * FROM publication"
            if workspace == "acb":
                if role not in LIBRARIES:
                    raise HTTPException(404)
                query = "SELECT p.*, a.bank FROM publication p CROSS JOIN acb_profiles a WHERE a.workspace=:role"
            row = dict(connection.execute(text(query), {"role": role}).mappings().one())
            if workspace == "acb":
                row["bank"] = projection(row["bank"])
            return Office.model_validate(row)
    except (SQLAlchemyError, ValueError):
        raise HTTPException(503, "Office temporarily unavailable") from None


@office_routes.get("/api/v1/acb/feeds/{name}")
def feed(name: str, request: Request) -> Response:
    if name not in {"banking.rss", "signals.html"}:
        raise HTTPException(404)
    try:
        with request.app.state.engine.connect() as conn:
            items = conn.scalar(text("SELECT bank->'feeds' FROM acb_publication"))
    except SQLAlchemyError:
        raise HTTPException(503, "Feed unavailable") from None
    if not items:
        raise HTTPException(503, "Feed unavailable")
    headers = {"Cache-Control": "no-store"}
    if name == "banking.rss":
        return Response(banking_rss(items), media_type="application/rss+xml", headers=headers)
    return Response(signals_html(items), media_type="text/html", headers=headers)


@office_routes.get("/api/v1/acb/documents/{name}")
def document(name: str, request: Request) -> Response:
    if not re.fullmatch(r"[A-Z]{2,3}-[0-9]{2}\.(pdf|docx)", name):
        raise HTTPException(404)
    try:
        with request.app.state.engine.connect() as conn:
            blob = conn.scalar(text("SELECT content FROM acb_file WHERE name=:name"), {"name": name})
    except SQLAlchemyError:
        raise HTTPException(503, "Document store unavailable") from None
    if not blob:
        raise HTTPException(404)
    mime = "application/pdf" if name.endswith(".pdf") else (
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document")
    return Response(bytes(blob), media_type=mime, headers={"Content-Disposition": f'attachment; filename="{name}"'})


def create_studio() -> FastAPI:
    """Keep middleware and state local to the public or private Studio instance."""
    from factory.application.services.privacy import PrivacyMiddleware
    from factory.adapters.local_ner import detect
    studio = FastAPI(title="ATOMS", openapi_url=None, lifespan=pool)
    studio.add_middleware(PrivacyMiddleware, detector=detect)
    if os.getenv("ATOMS_STUDIO_TELEMETRY") == "1":
        from factory.adapters.studio_telemetry import StudioTelemetry
        studio.add_middleware(StudioTelemetry)
    studio.include_router(router)
    studio.include_router(office_routes)
    for error in (Expired, Conflict, Capacity, SQLAlchemyError, RequestValidationError):
        studio.add_exception_handler(error, studio_error)
    return studio


app = create_studio()
