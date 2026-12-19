from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from starlette.middleware.sessions import SessionMiddleware
from sqlalchemy.exc import SQLAlchemyError
from factory.bootstrap import Factory
from factory.settings import secret
from factory.domain.errors import Rejected
from .http.routes import sessions, runs, agents, workflows


def contract():
    api = FastAPI(
        title="AI Factory",
        version="1.0.0",
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
        lifespan=lifespan,
    )
    for router in (sessions.router, runs.router, agents.router, workflows.router):
        api.include_router(router, prefix="/api/v1")
    return api


@asynccontextmanager
async def lifespan(api):
    api.state.factory = f = Factory()
    api.state.oidc = sessions.oidc(f.config)
    with f.uow() as db:
        if not db.ready()["schema_ok"]:
            raise RuntimeError("Schema mismatch")
    yield
    f.uow.engine.dispose()


app = contract()


@app.exception_handler(Rejected)
async def rejected(req, exc):
    return JSONResponse({"code": exc.code, "node_id": exc.node}, exc.status)


@app.exception_handler(RequestValidationError)
async def invalid(req, exc):
    return JSONResponse({"code": "INVALID_INPUT"}, 422)


@app.exception_handler(SQLAlchemyError)
async def unavailable(req, exc):
    return JSONResponse({"code": "DATABASE_UNAVAILABLE"}, 503)


@app.get("/health/live")
def live():
    return {"live": True}


@app.get("/health/ready")
def ready():
    with app.state.factory.uow() as db:
        status = db.ready()
    return JSONResponse(status, 200 if all(status.values()) else 503)


def secured():
    from factory.settings import Settings

    app.add_middleware(
        SessionMiddleware,
        secret_key=secret("SESSION_KEY"),
        session_cookie="af_oidc",
        https_only=not Settings().qa,
        same_site="lax",
        max_age=300,
    )
    return app
