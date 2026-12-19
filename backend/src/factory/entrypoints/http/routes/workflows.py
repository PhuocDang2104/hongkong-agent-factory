from uuid import uuid4
from fastapi import APIRouter, Depends, Header, Response
from factory.domain.errors import require
from factory.domain.workflow import WorkflowVersion
from factory.application.services.planner import answer
from ..dependencies import Context
from ..schemas import Create, Save, Deploy, Ask, Proposal

router = APIRouter()


def queue(db, a, kind, **values):
    job = db.add("jobs", actor=a, payload={"type": kind, **values}, step_key=str(uuid4()))
    return {"job_id": job["id"]}


@router.post("/assistant/queries", status_code=202)
def ask(data: Ask, ctx: Context = Depends()):
    def submit(db, a):
        db.get("runs", data.run_id)
        answer(db, data.model_dump())
        return queue(db, a, "ask", **data.model_dump())

    return ctx.write("read", data.model_dump(), submit, 202)


@router.post("/proposals", status_code=202)
def propose(data: Proposal, ctx: Context = Depends()):
    return ctx.write(
        "build", data.model_dump(), lambda db, a: queue(db, a, "proposal", **data.model_dump()), 202
    )


@router.get("/jobs/{id}")
def job(id: str, ctx: Context = Depends()):
    def read(db, p):
        row = db.get("jobs", id)
        require(row["actor"] == p.actor)
        return {"status": row["status"], "result": row["result"]}

    return ctx.read(read)


@router.get("/workflows")
def workflows(ctx: Context = Depends()):
    return ctx.read(lambda db, p: db.rows("workflows"))


@router.get("/workflows/{id}")
def workflow(id: str, response: Response, ctx: Context = Depends()):
    data = ctx.read(lambda db, p: ctx.f.flows.current(db, id))
    response.headers["ETag"] = str(data["version"])
    return data


@router.post("/workflows", status_code=201)
def create(data: Create, ctx: Context = Depends()):
    return ctx.write(
        "build", data.model_dump(), lambda db, a: ctx.f.flows.save(db, a, data.model_dump()), 201
    )


@router.put("/workflows/{id}/draft")
def save(id: str, data: Save, if_match: str = Header(), ctx: Context = Depends()):
    return ctx.write(
        "build", data.model_dump(), lambda db, a: ctx.f.flows.save(db, a, data.model_dump(), id, if_match)
    )


@router.post("/workflows/{id}/tests", status_code=202)
def test(id: str, ctx: Context = Depends()):
    def submit(db, a):
        v = ctx.f.flows.current(db, id)
        require(db.get("workflows", id)["creator"] == a)
        WorkflowVersion(v["graph"]).validate()
        return queue(db, a, "test", version_id=v["id"])

    return ctx.write("build", {}, submit, 202)


@router.post("/workflows/{id}/deploy")
@router.post("/workflows/{id}/rollback")
def deploy(id: str, data: Deploy, ctx: Context = Depends()):
    return ctx.write(
        "build", data.model_dump(), lambda db, a: ctx.f.flows.deploy(db, a, id, data.model_dump())
    )


@router.get("/workflows/{id}/versions")
def versions(id: str, ctx: Context = Depends()):
    return ctx.read(lambda db, p: db.rows("workflow_versions", workflow_id=id))


@router.post("/workflows/{id}/pause")
def pause(id: str, ctx: Context = Depends()):
    return ctx.write("build", {}, lambda db, a: ctx.f.flows.pause(db, a, id))


@router.post("/workflows/{id}/copy")
def copy(id: str, ctx: Context = Depends()):
    def clone(db, a):
        v = ctx.f.flows.current(db, id)
        return ctx.f.flows.save(db, a, {"name": v["name"] + " copy", "graph": v["graph"]})

    return ctx.write("build", {}, clone, 201)
