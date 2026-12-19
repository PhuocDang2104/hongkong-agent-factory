import hashlib
import os
import secrets
from datetime import timedelta
from fastapi import APIRouter, Depends, Request
from fastapi.responses import RedirectResponse
from authlib.integrations.starlette_client import OAuth
from factory.settings import secret
from factory.application.services.access import access
from ..dependencies import Context, session

router = APIRouter()


def oidc(config):
    oauth = OAuth()
    return oauth.register(
        "factory",
        client_id=os.environ["OIDC_CLIENT"],
        client_secret=secret("OIDC_SECRET"),
        server_metadata_url=config.issuer + "/.well-known/openid-configuration",
        client_kwargs={"scope": "openid", "code_challenge_method": "S256"},
    )


@router.get("/config")
def config(ctx: Context = Depends()):
    cfg = ctx.f.config
    return {
        "three_enabled": cfg.three,
        "model": cfg.model,
        "voice": False,
        "sandbox": True,
        "qa": cfg.qa,
        "has_session": bool(ctx.token),
    }


@router.get("/login")
async def login(request: Request):
    return await request.app.state.oidc.authorize_redirect(
        request, request.app.state.factory.config.origin + "/api/v1/callback"
    )


@router.get("/callback")
async def callback(request: Request):
    f = request.app.state.factory
    token = await request.app.state.oidc.authorize_access_token(request)
    actor = f.identity.subject(token["userinfo"])
    raw = secrets.token_urlsafe(40)
    with f.uow() as db:
        access(db, actor, "read", f.clock.now())
        db.add(
            "sessions",
            id=hashlib.sha256(raw.encode()).hexdigest(),
            actor=actor,
            csrf=secrets.token_urlsafe(),
            expires_at=f.clock.now() + timedelta(hours=4),
        )
        db.audit(actor, "login", "OK")
    response = RedirectResponse("/", status_code=303)
    response.set_cookie("af", raw, secure=not f.config.qa, httponly=True, samesite="lax", max_age=14400)
    return response


@router.get("/session")
def me(ctx: Context = Depends()):
    with ctx.f.uow() as db:
        row, p = ctx.principal(db)
        user = db.get("users", p.actor)
        return {
            "id": p.actor,
            "name": user["name"],
            "role": p.role,
            "preferences": user["preferences"],
            "csrf": row["csrf"],
        }


@router.post("/session/logout")
def logout(ctx: Context = Depends()):
    def run(db, actor):
        db.change("sessions", session(db, ctx.f, ctx.token)["id"], expires_at=ctx.f.clock.now())
        return {"ok": True}

    res = ctx.write("read", {}, run)
    res.delete_cookie("af")
    return res
