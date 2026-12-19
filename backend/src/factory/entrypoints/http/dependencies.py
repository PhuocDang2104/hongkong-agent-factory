import secrets
import hashlib
from fastapi import Request
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from factory.application.services.access import access
from factory.domain.errors import require, Rejected
from factory.domain.workflow import digest


def session(db, f, token):
    row = db.find("sessions", id=hashlib.sha256(token.encode()).hexdigest())
    require(row and row["expires_at"] > f.clock.now(), "SESSION_EXPIRED", 401)
    return row


class Context:
    def __init__(self, request: Request):
        self.request = request
        self.f = request.app.state.factory
        self.token = request.cookies.get("af", "")

    def principal(self, db, permission="read"):
        row = session(db, self.f, self.token)
        policy = access(db, row["actor"], permission, self.f.clock.now())
        return row, policy

    def read(self, fn):
        with self.f.uow() as db:
            _, policy = self.principal(db)
            return fn(db, policy)

    def write(self, permission, data, fn, status=200):
        req = self.request
        key = req.headers.get("idempotency-key", "")
        require(12 <= len(key) <= 100, "KEY_REQUIRED", 422)
        route = req.method + " " + req.url.path
        h = digest([data, req.headers.get("if-match")])
        with self.f.uow() as db:
            row, policy = self.principal(db, permission)
            require(
                req.headers.get("origin") == self.f.config.origin
                and secrets.compare_digest(req.headers.get("x-csrf-token", ""), row["csrf"]),
                "CSRF",
            )
            actor = policy.actor
            db.lock(digest([actor, route, key]))
            old = db.find("command_results", actor=actor, route=route, key=key)
            if old:
                require(old["digest"] == h, "KEY_REUSED", 409)
                return JSONResponse(old["result"], old["code"])
            try:
                # Only intentional stale transitions must survive a rejected command.
                with db.conn.begin_nested():
                    try:
                        body = jsonable_encoder(fn(db, actor))
                    except Rejected as err:
                        if err.code not in ("STALE_CASE", "EXPIRED", "CONTACT_BLOCKED"):
                            raise
                        body, status = {"code": err.code}, err.status
            except Rejected as err:
                body, status = {"code": err.code, "node_id": err.node}, err.status
            db.audit(actor, route, body.get("code", "OK"))
            db.add("command_results", actor=actor, route=route, key=key, digest=h, result=body, code=status)
        headers = {"ETag": str(body["version"])} if "version" in body else {}
        return JSONResponse(body, status, headers=headers)
