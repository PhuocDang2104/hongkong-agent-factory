from factory.domain.approvals import Approval
from factory.domain.events import Event
from factory.domain.errors import require, Rejected
from .start_run import deployment, enqueue
from .execute_step import existing, draft
from ..services.access import access


class DecideApproval:
    def __init__(self, source, clock, model):
        self.source, self.clock, self.model = source, clock, model

    def execute(self, db, actor, id, body):
        pointer = db.get("approvals", id)
        cr = db.get("case_runs", pointer["case_run_id"])
        rid, ref = cr["run_id"], cr["case_id"]
        run = db.get("runs", rid)
        dep, wf = deployment(db, run["deployment_id"], self.model)
        now = self.clock.now()
        access(db, dep["actor"], "build", now, True)
        edit = "body" in body
        access(db, actor, "build" if edit else "decide", now, True)
        current = self.source.load(db, ref, True)
        cr = db.get("case_runs", cr["id"], True)
        ap = db.get("approvals", id, True)
        letter = db.get("drafts", ap["draft_id"], True)
        if edit:
            require(
                letter["creator"] == actor
                and ap["status"] in ("OPEN", "RETURNED")
                and cr["approval_id"] == id
                and ap["case_version"] == current.version
                and body["draft_hash"] == letter["draft_hash"],
                "STALE_DRAFT",
                409,
            )
            db.change("approvals", id, status="REPLACED")
            return draft(db, cr, actor, body["body"], now)
        approval = Approval(
            letter["creator"], ap["case_version"], letter["draft_hash"], ap["status"], ap["expires_at"]
        )
        try:
            status = approval.decide(
                actor, current, now, body["decision"], body["draft_hash"], body.get("reason")
            )
            require(
                cr["approval_id"] == id and wf.evaluate(current).state == "WAITING_APPROVAL",
                "STALE_CASE",
                409,
            )
        except Rejected as error:
            if error.code in {"STALE_CASE", "EXPIRED", "CONTACT_BLOCKED"} and ap["status"] == "OPEN":
                db.change("approvals", id, status="STALE", reason=error.code)
                db.event(rid, Event.BLOCKED, ref, reason=error.code)
                stale = db.change(
                    "case_runs", cr["id"], state="RECEIVED", case_version=current.version, reason=error.code
                )
                if error.code != "EXPIRED":
                    enqueue(db, run["creator"], stale)
                else:
                    db.change("case_runs", cr["id"], state="manual_review")
                    db.add(
                        "tasks",
                        ignore=True,
                        case_id=ref,
                        task_kind="manual_review",
                        case_version=current.version,
                    )
            raise
        db.change("approvals", id, status=status, decided_by=actor, reason=body.get("reason"))
        if status == "RETURNED":
            db.change("case_runs", cr["id"], state="RETURNED", desk_id="desk.bong", updated_at=now)
            db.event(rid, Event.BLOCKED, ref, reason=status)
            return {"status": status}
        receipt = db.add(
            "effects",
            ignore=True,
            case_id=ref,
            action="reminder",
            business_date_hk=run["business_date_hk"],
            approval_id=id,
            actor=actor,
            body=letter["body"],
        ) or existing(db, run, ref)
        db.change("case_runs", cr["id"], state="RECEIPT", receipt_id=receipt["id"], updated_at=now)
        db.event(rid, Event.RECEIPT, ref, receipt_id=receipt["id"])
        return {"receipt_id": receipt["id"]}
