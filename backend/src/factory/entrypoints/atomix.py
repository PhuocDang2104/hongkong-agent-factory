"""Read-only publication of a synthetic software studio, isolated from the trade API."""

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Response
from pydantic import BaseModel
from sqlalchemy import URL, create_engine, text
from sqlalchemy.exc import SQLAlchemyError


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


app = FastAPI(title="ATOMIX", openapi_url=None, lifespan=pool)


@app.get("/api/v1/office")
def office(response: Response) -> Office:
    response.headers["Cache-Control"] = "no-store"
    try:
        with app.state.engine.connect() as connection:
            row = connection.execute(text("SELECT * FROM publication")).mappings().one()
            return Office.model_validate(dict(row))
    except (SQLAlchemyError, ValueError):
        raise HTTPException(503, "Office temporarily unavailable") from None
