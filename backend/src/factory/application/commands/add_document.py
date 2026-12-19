from hashlib import sha256
from factory.domain.events import Event
from factory.domain.errors import require
from .start_run import enqueue
from ..services.access import access


class AddDocument:
    def __init__(self, clock):
        self.clock = clock

    def execute(self, db, actor, ref, kind, content):
        runs = [(db.get("runs", cr["run_id"]), cr) for cr in db.rows("case_runs", case_id=ref)]
        for dep in sorted({r["deployment_id"] for r, _ in runs}):
            db.lock("deployment:" + dep)
        access(db, actor, "import", self.clock.now(), True)
        case = db.get("cases", ref, True)
        require(kind in {"transport", "statement"} and content.startswith(b"%PDF-"), "INVALID_SOURCE", 422)
        if not db.add(
            "documents",
            ignore=True,
            case_id=ref,
            kind=kind,
            content=content,
            digest=sha256(content).hexdigest(),
        ):
            return
        v = case["version"] + 1
        db.change("cases", ref, version=v)
        for run, old in runs:
            cr = db.get("case_runs", old["id"], True)
            if cr["state"] not in ("WAITING_APPROVAL", "RECEIVED", "RETURNED"):
                continue
            db.event(run["id"], Event.CHANGED, ref, version=v, reason="DOCUMENT_ADDED")
            if cr["approval_id"]:
                db.get("approvals", cr["approval_id"], True)
                db.change("approvals", cr["approval_id"], status="STALE", reason="STALE_CASE")
                db.event(run["id"], Event.BLOCKED, ref, reason="STALE_CASE")
            updated = db.change(
                "case_runs",
                cr["id"],
                case_version=v,
                state="RECEIVED",
                reason="STALE_CASE",
                desk_id="desk.cam",
                updated_at=self.clock.now(),
            )
            enqueue(db, run["creator"], updated)
        db.audit(actor, "document.add", "DOCUMENT_ADDED")
