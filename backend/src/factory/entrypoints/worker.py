import json
import time
from pathlib import Path
from datetime import datetime, timezone, timedelta
from sqlalchemy.exc import SQLAlchemyError
from factory.bootstrap import Factory
from factory.application.services.access import access
from factory.application.services.planner import answer, propose
from factory.application.commands.test_workflow import trial
from factory.domain.workflow import WorkflowVersion
from factory.domain.errors import Rejected, require
from factory.domain.runs import HKT


def scheduler(f):
    now = f.clock.now().astimezone(HKT)
    days = json.loads(Path("calendars/hk.json").read_text())
    if (
        now.year != days["year"]
        or now.weekday() > 4
        or now.date().isoformat() in days["closed"]
        or now.hour != 9
    ):
        return
    slot = now.replace(minute=0, second=0, microsecond=0)
    with f.uow() as db:
        pending = [
            d
            for d in db.rows("deployments", active=True)
            if d["created_at"] <= slot and not db.find("runs", deployment_id=d["id"], scheduled_at=slot)
        ]
    for d in pending:
        try:
            with f.uow() as db:
                wf = WorkflowVersion(db.get("workflow_versions", d["version_id"])["graph"])
                f.start.execute(db, d["actor"], d["id"], wf.validate()["source"]["dataset"], slot)
        except Rejected:
            continue


def work(f, job):
    data = job["payload"]
    actor = job["actor"]
    kind = data["type"]
    permission = "read" if kind == "ask" else "build"
    with f.uow() as db:
        access(db, actor, permission, f.clock.now())
        if kind == "case":
            wf, case = f.step.prepare(db, job)
        elif kind == "test":
            v = db.get("workflow_versions", data["version_id"])
            ds = WorkflowVersion(v["graph"]).validate()["source"]["dataset"]
            cases = [f.source.load(db, ref) for ref in f.source.list_due(db, ds)]
        elif kind == "ask":
            result = answer(db, data)
    if kind == "case":
        prepared = (case, wf.evaluate(case))
    elif kind == "test":
        result = trial(v["graph"], f.config.model, cases, f.clock)
    elif kind == "proposal":
        result = propose(data, f.model.interpret("build", data["prompt"]))
    elif kind == "ask" and f.config.model != "rules":
        intent = f.model.interpret("ask", data["text"])
        if intent.get("bulk"):
            result = {
                "answer": "Open the review queue for individual decisions.",
                "citations": [],
                "allowed_actions": ["queue"],
            }
    with f.uow() as db:
        if not db.leased(job):
            return
        access(db, actor, permission, f.clock.now())
        if kind == "case":
            result = f.step.commit(db, job, prepared)
        if kind == "test":
            current = db.get("workflow_versions", data["version_id"])
            require(current["digest"] == result["digest"], "RETEST_REQUIRED", 409)
            db.add(
                "test_reports",
                version_id=v["id"],
                digest=result["digest"],
                passed=result["passed"],
                report=result,
            )
            if current["status"] == "Draft" and result["passed"]:
                db.change("workflow_versions", v["id"], status="Tested")
        db.change("jobs", job["id"], status="DONE", result=result, payload={"type": kind})
        db.audit(actor, "worker." + kind, "DONE")


def tick(f):
    with f.uow() as db:
        require(db.ready()["schema_ok"], "SCHEMA_MISMATCH", 503)
        if not db.add("heartbeat", ignore=True, id="worker"):
            db.change("heartbeat", "worker", seen_at=datetime.now(timezone.utc))
        jobs = db.claim()
    for job in jobs:
        try:
            work(f, job)
        except Exception as e:
            code = e.code if isinstance(e, Rejected) else type(e).__name__
            print("job", job["id"], code, flush=True)
            with f.uow() as db:
                if db.leased(job):
                    if job["attempt"] < 2 and not isinstance(e, Rejected):
                        db.change(
                            "jobs",
                            job["id"],
                            status="READY",
                            available_at=datetime.now(timezone.utc) + timedelta(seconds=1),
                        )
                    else:
                        db.change("jobs", job["id"], status="FAILED", result={"error": code})
                        db.audit(job["actor"], "job.failed", code)
                        if job["payload"]["type"] == "case":
                            cr = db.get("case_runs", job["payload"]["cr"], True)
                            if cr["state"] == "RECEIVED":
                                db.change("case_runs", cr["id"], state="manual_review", reason=code)
                                db.add(
                                    "tasks",
                                    ignore=True,
                                    case_id=cr["case_id"],
                                    case_version=cr["case_version"],
                                    task_kind="manual_review",
                                )
                                db.event(cr["run_id"], "action.blocked", cr["case_id"], reason=code)


def main():
    f = Factory()
    due = 0
    while True:
        try:
            tick(f)
            if time.monotonic() >= due:
                scheduler(f)
                due = time.monotonic() + 15
        except SQLAlchemyError:
            print("DATABASE_UNAVAILABLE", flush=True)
            time.sleep(2)
        time.sleep(0.35)


if __name__ == "__main__":
    main()
