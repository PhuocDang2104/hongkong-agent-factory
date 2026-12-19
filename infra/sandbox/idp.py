"""Isolated OIDC provider for QA. Never included in the application image."""

import secrets
import time
from urllib.parse import urlencode
from authlib.jose import JsonWebKey, jwt
from fastapi import FastAPI, Request
from fastapi.responses import RedirectResponse, HTMLResponse
from urllib.parse import parse_qs

app = FastAPI()
issuer = "http://idp:9000"
public = "http://localhost:8080/qa-idp"
callback = "http://localhost:8080/api/v1/callback"
key = JsonWebKey.generate_key("RSA", 2048, is_private=True, options={"kid": "qa"})
codes = {}
users = ("maker", "checker", "checker_2", "data_owner")


@app.get("/.well-known/openid-configuration")
def metadata():
    return {
        "issuer": issuer,
        "authorization_endpoint": public + "/authorize",
        "token_endpoint": issuer + "/token",
        "jwks_uri": issuer + "/keys",
        "id_token_signing_alg_values_supported": ["RS256"],
    }


@app.get("/keys")
def keys():
    return {"keys": [key.as_dict(is_private=False)]}


@app.get("/authorize")
def authorize(
    client_id: str, redirect_uri: str, state: str, nonce: str, user: str = ""
):
    if client_id != "factory-qa" or redirect_uri != callback:
        return HTMLResponse("Invalid client", 400)
    if user not in users:
        links = "".join(
            '<a href="?'
            + urlencode(
                dict(
                    client_id=client_id,
                    redirect_uri=callback,
                    state=state,
                    nonce=nonce,
                    user=u,
                )
            )
            + '">'
            + u
            + "</a>"
            for u in users
        )
        return HTMLResponse(
            '<meta name="viewport" content="width=device-width"><title>ATOMIX · QA</title><style>body{background:#f2f6fc;color:#182844;font:15px system-ui;max-width:380px;padding:10vh 24px;margin:auto}a{display:block;text-decoration:none;background:white;color:#2058d6;box-shadow:0 4px 16px #183a6810;border:1px solid #d5e1f3;border-radius:12px;margin:12px 0;padding:16px;font-weight:650}a:hover{border-color:#2058d6}a:after{content:"";float:right;width:7px;height:7px;border:solid currentColor;border-width:2px 2px 0 0;transform:rotate(45deg);margin:7px}</style><img width="42" src="/mark.svg" alt=""><h1>ATOMIX</h1><p>Choose a QA identity · Synthetic data only</p>'
            + links
        )
    code = secrets.token_urlsafe()
    codes[code] = (user, nonce, time.time() + 60)
    return RedirectResponse(callback + "?" + urlencode({"code": code, "state": state}))


@app.post("/token")
async def token(request: Request):
    form = parse_qs((await request.body()).decode())
    user, nonce, expires = codes.pop(form["code"][0])
    if time.time() > expires or form["redirect_uri"][0] != callback:
        return {"error": "invalid_grant"}
    now = int(time.time())
    id_token = jwt.encode(
        {"alg": "RS256", "kid": "qa"},
        {
            "sub": user,
            "iss": issuer,
            "aud": "factory-qa",
            "iat": now,
            "exp": now + 300,
            "nonce": nonce,
        },
        key,
    ).decode()
    return {
        "token_type": "Bearer",
        "access_token": secrets.token_urlsafe(),
        "id_token": id_token,
        "expires_in": 300,
    }
