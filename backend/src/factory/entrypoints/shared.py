"""Only the synthetic demo write service. The console and its credentials are unrelated."""

from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response
from pydantic import BaseModel, Field

from factory.application.ports.studio import Change, StudioStore

ACCOUNTS = {
    "an.tm@acb.example": "procurement",
    "linh.nn@acb.example": "atm",
    "vy.lt@acb.example": "compliance",
}


def store(request: Request, response: Response) -> StudioStore:
    response.headers["Cache-Control"] = "no-store"
    if not hasattr(request.app.state, "studio"):
        raise HTTPException(404)
    if request.headers.get("x-atoms-client") != "studio" or request.headers.get(
        "sec-fetch-site", "same-origin"
    ) != "same-origin":
        raise HTTPException(403)
    return request.app.state.studio


router = APIRouter(prefix="/api/v1/studio")


class Login(BaseModel):
    username: str = Field(max_length=96)
    password: str = Field(max_length=96)


def cookie(username: str):
    if username not in ACCOUNTS:
        raise HTTPException(401)
    return "__Host-atoms-" + ACCOUNTS[username]


def identity(request: Request, x_atoms_account: str = Header("")):
    token = request.cookies.get(cookie(x_atoms_account))
    if not token:
        raise HTTPException(401)
    return x_atoms_account, token


@router.post("/login")
def login(body: Login, response: Response, db: StudioStore = Depends(store),
          x_atoms_sandbox: UUID | None = Header(None)):
    name = body.username.lower().strip()
    if name not in ACCOUNTS or body.password != "vnpt-demo":
        raise HTTPException(401)
    token = db.issue(name, x_atoms_sandbox)
    response.set_cookie(cookie(name), token, secure=True, httponly=True, samesite="strict", max_age=43200)
    return {"username": name}


@router.post("/logout")
def logout(response: Response, db: StudioStore = Depends(store), auth=Depends(identity)):
    name, token = auth
    db.revoke(token)
    response.delete_cookie(cookie(name), secure=True, httponly=True, samesite="strict")
    return {"signedOut": True}


@router.get("/workspace")
def read(since: int = -1, db: StudioStore = Depends(store), auth=Depends(identity)):
    result = db.read(*auth, since)
    if result is None:
        return Response(status_code=204, headers={"Cache-Control": "no-store"})
    return result


@router.put("/workspace")
def modify(change: Change, db: StudioStore = Depends(store), auth=Depends(identity)):
    return {"version": db.commit(*auth, change)}
