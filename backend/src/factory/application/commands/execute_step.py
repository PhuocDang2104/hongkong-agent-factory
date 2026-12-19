from datetime import timedelta
from hashlib import sha256
from factory.domain.cases import REQUIRED
from factory.domain.events import Event
from factory.domain.errors import require
from .start_run import deployment, enqueue
from ..services.access import access


def draft(db, cr, creator, body, now):
    h = sha256(body.encode()).hexdigest()
    common = {"case_run_id": cr["id"], "case_version": cr["case_version"], "draft_hash": h}
    row = db.add("drafts", creator=creator, body=body, **common)
    ap = db.add("approvals", draft_id=row["id"], expires_at=now + timedelta(hours=8), **common)
    db.change(
        "case_runs",
        cr["id"],
        state="WAITING_APPROVAL",
        approval_id=ap["id"],
        desk_id="desk.com",
        updated_at=now,
    )
    db.event(
        cr["run_id"],
        Event.HANDOFF,
        cr["case_id"],
        from_desk="desk.bong",
        to_desk="desk.com",
        version=cr["case_version"],
        approval_id=ap["id"],
    )
    db.event(cr["run_id"], Event.PENDING, cr["case_id"], approval_id=ap["id"], to_desk="desk.com")
    return {"approval_id": ap["id"]}


def existing(db, run, ref):
    return db.find("effects", case_id=ref, action="reminder", business_date_hk=run["business_date_hk"])


class ExecuteStep:
    def __init__(self, source, store, clock, model):
        self.source, self.store, self.clock, self.model = source, store, clock, model

    def prepare(self, db, job):
        cr = db.get("case_runs", job["payload"]["cr"])
        run = db.get("runs", cr["run_id"])
        _, wf = deployment(db, run["deployment_id"], self.model)
        access(db, job["actor"], "build", self.clock.now())
        return wf, self.source.load(db, cr["case_id"])

    def commit(self, db, job, prepared):
        cr = db.get("case_runs", job["payload"]["cr"])
        rid, ref = cr["run_id"], cr["case_id"]
        run = db.get("runs", rid)
        _, wf = deployment(db, run["deployment_id"], self.model)
        now = self.clock.now()
        access(db, job["actor"], "build", now, True)
        case = self.source.load(db, ref, True)
        cr = db.get("case_runs", cr["id"], True)
        if not db.leased(job) or cr["state"] != "RECEIVED":
            return {}
        if case != prepared[0]:
            enqueue(db, job["actor"], db.change("case_runs", cr["id"], case_version=case.version))
            return {}
        outcome = prepared[1]
        require(wf.evaluate(case) == outcome, "STALE_WORKFLOW", 409)
        db.event(rid, Event.CHECK, ref, to_desk="desk.muc")
        sources = [{"id": d["id"], "kind": d["kind"], "page": 1} for d in db.rows("documents", case_id=ref)]
        checklist = "\n".join(
            f"{k} · {'missing' if k in outcome.missing else 'on file'}"
            for k in wf.validate().get("verify", {}).get("required", REQUIRED[case.dataset])
        )
        check = self.store.put(db, cr, "checklist", checklist or f"Overdue · {case.days} days", sources)
        changes = dict(state=outcome.state, desk_id=outcome.desk, checklist_id=check, updated_at=now)
        if outcome.state == "WAITING_APPROVAL":
            old = existing(db, run, ref)
            if old:
                changes.update(state="RECEIPT", receipt_id=old["id"])
                db.event(rid, Event.RECEIPT, ref, receipt_id=old["id"], reason="ALREADY_SENT")
            else:
                db.event(rid, Event.HANDOFF, ref, from_desk="desk.muc", to_desk="desk.bong")
                if "brief" in outcome.steps:
                    changes["brief_id"] = self.store.put(
                        db,
                        cr,
                        "brief",
                        f"{case.alias} · {ref} · Missing {', '.join(outcome.missing)}",
                        [check],
                    )
                draft(db, cr, run["creator"], case.reminder(outcome.missing), now)
        elif outcome.state == "SKIPPED":
            db.event(rid, Event.SKIP, ref, reason="BELOW_THRESHOLD")
        else:
            reason = "CONTACT_DISABLED" if not case.contact else outcome.state.upper()
            changes.update(reason=cr["reason"] or reason)
            db.add("tasks", ignore=True, case_id=ref, case_version=case.version, task_kind=outcome.state)
            db.event(rid, Event.TASK, ref, reason=reason, state=outcome.state, to_desk=outcome.desk)
        db.change("case_runs", cr["id"], **changes)
        return {"steps": list(outcome.steps)}
