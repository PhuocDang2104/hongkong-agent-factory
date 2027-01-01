"""Workspace-locked SQL persistence for private report evidence, never client-writable."""
from sqlalchemy import text

from factory.application.ports.studio import Capacity, Conflict
from factory.application.services.report_review import ReportDraft, authorize_receipt, review_cells


def _items(db, account, desks):
    keys = [f"{kind}:{desk}" for desk in desks for kind in ("desk", "session", "flow", "deleted", "report")]
    return dict(db.execute(text("""
        SELECT key, body FROM shared.item WHERE account=:account AND key = ANY(:keys)
    """), {"account": account, "keys": keys}).all())


def _draft(items, desk):
    raw = items.get("report:" + desk)
    return ReportDraft.model_validate(raw) if raw else None


def _clear(db, account, desk):
    db.execute(text("DELETE FROM shared.item WHERE account=:account AND key=:key"),
               {"account": account, "key": "report:" + desk})


def _put(db, account, version, draft):
    db.execute(text("""
        INSERT INTO shared.item(account,key,body,version) VALUES (:account,:key,CAST(:body AS jsonb),:version)
        ON CONFLICT (account,key) DO UPDATE SET body=excluded.body, version=excluded.version, updated_at=now()
    """), {"account": account, "key": "report:" + draft.desk,
           "body": draft.model_dump_json(), "version": version})
    if db.scalar(text("""
        SELECT (SELECT coalesce(sum(octet_length(body::text)),0) FROM shared.item WHERE account=:account)
             + (SELECT coalesce(sum(octet_length(body::text)),0) FROM shared.run WHERE account=:account)
             > 12582912
    """), {"account": account}):
        raise Capacity()


class ReportStore:
    """Internal items have an independent revision and never advance the public poll cursor."""

    def stage_report(self, username, token, draft):
        draft = ReportDraft.model_validate(draft)
        with self.transaction(username, token, write=True) as (db, account, version):
            items = _items(db, account, [draft.desk])
            previous = _draft(items, draft.desk)
            if (not draft.matches(items) or (items.get("desk:" + draft.desk) or {}).get("pendingReview")
                    or previous and previous.matches(items)):
                raise Conflict()
            _put(db, account, version, draft)

    def pending_report(self, username, token, desk):
        with self.transaction(username, token) as (db, account, _):
            items = _items(db, account, [desk])
            draft = _draft(items, desk)
            if draft and draft.matches(items) and not (items.get("desk:" + desk) or {}).get("pendingReview"):
                return draft.result()
            return None

    def review_report(self, username, token, change, suggestion=""):
        with self.transaction(username, token, write=True) as (db, account, version):
            items = _items(db, account, [change.desk])
            draft = _draft(items, change.desk)
            if (not draft or not draft.matches(items)
                    or (items.get("desk:" + change.desk) or {}).get("pendingReview")):
                raise Conflict()
            revised = review_cells(draft, change, suggestion)
            if revised is None:
                _clear(db, account, change.desk)
                return None
            _put(db, account, version, revised)
            return revised.result()


def guard_reports(db, account, change):
    """Keep authority, receipt insertion and proof consumption in one transaction."""
    desks = {r.desk for r in change.runs}
    desks.update(k[5:] for k in change.items if k.startswith("desk:"))
    if not desks:
        return
    items = _items(db, account, desks)
    for desk in desks:
        draft = _draft(items, desk)
        key = "desk:" + desk
        before = (items.get(key) or {}).get("pendingReview")
        after = change.items.get(key, items.get(key) or {}).get("pendingReview")
        receipts = [r.receipt for r in change.runs if r.desk == desk]
        if not (draft or (before or {}).get("table") or (after or {}).get("table")
                or any(r.table for r in receipts)
                or any("tableReport" in ((state.get("session:" + desk) or {}).get("skills") or [])
                       for state in (items, change.items))):
            continue
        if len(receipts) > 1:
            raise Conflict()
        receipt = receipts[0] if receipts else None
        if (receipt and receipt.status in ("COMPLETED", "REVIEW")
                and (not draft or not draft.matches(items | change.items))):
            raise Conflict()
        if authorize_receipt(items, desk, receipt, after, draft):
            _clear(db, account, desk)
