from factory.domain.cases import REQUIRED


def snapshot(db, id):
    run = db.get("runs", id)
    dep = db.get("deployments", run["deployment_id"])
    v = db.get("workflow_versions", dep["version_id"])
    cases = []
    for cr in db.rows("case_runs", run_id=id):
        row = db.get("cases", cr["case_id"])
        cases.append(
            {
                **cr,
                "case_ref": row["id"],
                "alias": row["alias"],
                "version": row["version"],
                "dataset": row["dataset"],
                "deadline": db.get("approvals", cr["approval_id"])["expires_at"]
                if cr["approval_id"] and cr["state"] == "WAITING_APPROVAL" else None,
            }
        )
    return {
        **run,
        "run_id": id,
        "cases": cases,
        "workflow_id": dep["workflow_id"],
        "workflow_version": v["version"],
        "events": db.events_after(id, max(0, run["last_seq"] - 200)),
    }


def approval(db, id, actor, role, now):
    ap = db.get("approvals", id)
    cr = db.get("case_runs", ap["case_run_id"])
    row = db.get("cases", cr["case_id"])
    d = db.get("drafts", ap["draft_id"])
    docs = [{"id": s["id"], "kind": s["kind"], "page": 1} for s in db.rows("documents", case_id=row["id"])]
    live = db.get("deployments", db.get("runs", cr["run_id"])["deployment_id"])["active"]
    can = (
        live and ap["status"] == "OPEN" and ap["expires_at"] > now and row["version"] == ap["case_version"]
    )
    return {
        **ap,
        "alias": row["alias"],
        "case_ref": row["id"],
        "run_id": cr["run_id"],
        "version": row["version"],
        "creator": d["creator"],
        "body": d["body"],
        "documents": docs,
        "required": REQUIRED[row["dataset"]],
        "checklist_id": cr["checklist_id"],
        "brief_id": cr["brief_id"],
        "can_decide": can and role == "checker" and actor != d["creator"],
        "can_edit": live and actor == d["creator"] and (can or ap["status"] == "RETURNED"),
        "receipt_id": cr["receipt_id"] if ap["status"] == "APPROVED" else None,
    }
