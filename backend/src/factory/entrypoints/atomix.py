"""Read-only publication of a synthetic software studio, isolated from the trade API."""

from contextlib import asynccontextmanager
from pathlib import Path
import re

from fastapi import FastAPI, HTTPException, Response
from pydantic import BaseModel
from sqlalchemy import URL, create_engine, text
from sqlalchemy.exc import SQLAlchemyError

from factory.acb_publication import banking_rss, signals_html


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
    try:
        yield
    finally:
        engine.dispose()


app = FastAPI(title="ATOMS", openapi_url=None, lifespan=pool)


@app.get("/api/v1/office", response_model_exclude_none=True)
def office(response: Response, workspace: str = "") -> Office:
    response.headers["Cache-Control"] = "no-store"
    try:
        with app.state.engine.connect() as connection:
            query = "SELECT * FROM publication"
            if workspace == "acb":
                query += " CROSS JOIN acb_publication"
            row = connection.execute(text(query)).mappings().one()
            return Office.model_validate(dict(row))
    except (SQLAlchemyError, ValueError):
        raise HTTPException(503, "Office temporarily unavailable") from None


@app.get("/api/v1/acb/feeds/{name}")
def feed(name: str) -> Response:
    if name not in {"banking.rss", "signals.html"}:
        raise HTTPException(404)
    try:
        with app.state.engine.connect() as conn:
            items = conn.scalar(text("SELECT bank->'feeds' FROM acb_publication"))
    except SQLAlchemyError:
        raise HTTPException(503, "Feed unavailable") from None
    if not items:
        raise HTTPException(503, "Feed unavailable")
    headers = {"Cache-Control": "no-store"}
    if name == "banking.rss":
        return Response(banking_rss(items), media_type="application/rss+xml", headers=headers)
    return Response(signals_html(items), media_type="text/html", headers=headers)


@app.get("/api/v1/acb/documents/{name}")
def document(name: str) -> Response:
    if not re.fullmatch(r"[A-Z]{2,3}-[0-9]{2}\.(pdf|docx)", name):
        raise HTTPException(404)
    try:
        with app.state.engine.connect() as conn:
            blob = conn.scalar(text("SELECT content FROM acb_file WHERE name=:name"), {"name": name})
    except SQLAlchemyError:
        raise HTTPException(503, "Document store unavailable") from None
    if not blob:
        raise HTTPException(404)
    mime = "application/pdf" if name.endswith(".pdf") else (
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document")
    return Response(bytes(blob), media_type=mime, headers={"Content-Disposition": f'attachment; filename="{name}"'})
