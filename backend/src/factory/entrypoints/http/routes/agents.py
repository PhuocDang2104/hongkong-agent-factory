from dataclasses import asdict
from datetime import timedelta
from fastapi import APIRouter, Depends
from factory.domain.agents import AgentSpec, Offer
from factory.domain.errors import require
from factory.application.services.access import grant
from ..dependencies import Context
from ..schemas import Agent, OfferDecision, Preferences

router = APIRouter()


@router.get("/agents")
def agents(ctx: Context = Depends()):
    return ctx.read(lambda db, p: db.rows("agents"))


@router.get("/agents/{id}")
def agent(id: str, ctx: Context = Depends()):
    def read(db, p):
        agent = db.get("agents", id)
        offer = db.find("offers", agent_id=id)
        if offer and offer["grant_id"]:
            g = db.get("grants", offer["grant_id"])
            offer["expires_at"] = g["expires_at"]
            if not grant(g).allows(agent["creator"], "headers:read", ctx.f.clock.now(), id):
                offer["status"] = "INACTIVE"
        return {**agent, "offer": offer}

    return ctx.read(read)


@router.post("/agents", status_code=201)
def create(data: Agent, ctx: Context = Depends()):
    def add(db, a):
        db.lock("team:agents")
        prior = db.find("agents", name=data.name)
        if prior:
            return prior
        require(len(db.rows("agents")) < 5, "TEAM_LIMIT", 409)
        row = db.add(
            "agents",
            creator=a,
            name=data.name,
            desk_id=data.desk_id,
            spec=asdict(AgentSpec("Normalize headers", (), creator=a)),
        )
        db.add("offers", agent_id=row["id"], creator=a, scope="headers:read", status="PENDING")
        return row

    return ctx.write("build", data.model_dump(), add, 201)


@router.get("/offers/{id}")
def offer(id: str, ctx: Context = Depends()):
    return ctx.read(lambda db, p: db.get("offers", id))


@router.get("/offers")
def offers(ctx: Context = Depends()):
    return ctx.read(lambda db, p: db.rows("offers"))


@router.post("/offers/{id}/decisions")
def decide(id: str, data: OfferDecision, ctx: Context = Depends()):
    def perform(db, a):
        row = db.get("offers", id, True)
        g = row["grant_id"]
        agent = db.get("agents", row["agent_id"], True)
        Offer(row["creator"], row["agent_id"], row["scope"]).decide(a, data.hours)
        now = ctx.f.clock.now()
        db.lock_access(row["creator"])
        if data.decision == "revoke":
            require(g and row["status"] == "ACTIVE", "ALREADY_DECIDED", 409)
            db.change("grants", g, revoked_at=now)
            db.change(
                "agents", agent["id"], spec={**agent["spec"], "tools": []}, version=agent["version"] + 1
            )
            return db.change("offers", id, status="REVOKED")
        require(row["status"] == "PENDING", "ALREADY_DECIDED", 409)
        if data.decision == "reject":
            return db.change("offers", id, status="REJECTED")
        record = db.add(
            "grants",
            principal=row["creator"],
            resource=row["agent_id"],
            action=row["scope"],
            purpose="sandbox",
            expires_at=now + timedelta(hours=data.hours),
        )
        ctx.f.tools.normalize(grant(record), row["creator"], agent["id"], ["發票號碼", "Amount"])
        db.change(
            "agents",
            agent["id"],
            spec={**agent["spec"], "tools": ["normalize_headers@1"]},
            version=agent["version"] + 1,
        )
        return db.change("offers", id, status="ACTIVE", grant_id=record["id"])

    return ctx.write("grant", data.model_dump(), perform)


@router.get("/tools")
def catalog(ctx: Context = Depends()):
    return ctx.read(
        lambda db, p: [{"agent": r["id"], "capabilities": r["spec"]["tools"]} for r in db.rows("agents")]
    )


@router.get("/users")
def users(ctx: Context = Depends()):
    return ctx.read(lambda db, p: [{"id": r["id"], "name": r["name"]} for r in db.rows("users")])


@router.put("/preferences")
def settings(data: Preferences, ctx: Context = Depends()):
    return ctx.write(
        "read",
        data.model_dump(),
        lambda db, a: db.change("users", a, preferences=data.model_dump())["preferences"],
    )
