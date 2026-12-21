"""Acceptance tests for the pinned graph, PostgreSQL checkpoints and the simulator outbox."""

from datetime import datetime, timezone
import os
from uuid import uuid4

import pytest

from factory.domain.errors import Rejected

pytest.importorskip("langgraph.checkpoint.postgres")
pytest.importorskip("boto3")
from factory.sovereign import builder, knowledge, runtime  # noqa: E402
from factory.sovereign.db import ACTOR, transaction  # noqa: E402

pytestmark = pytest.mark.skipif(not os.getenv("ATOMS_TEST_DSN_FILE"), reason="Requires isolated ATOMS stack")


def _deploy(db, kind):
    job = builder.propose(db, None, f"{kind} without an LLM", kind=kind)
    for answer in ("CONFIRM", "PROPOSE", "TEST", "APPROVE"):
        job = builder.decide(db, job["id"], job["version"], answer)
    assert job["reports"]["Theo"]["passed"]
    return builder.deploy(db, job["id"], job["version"])["desk_id"]


@pytest.fixture(scope="module")
def provisioned():
    # New synthetic scope, no demo seeds. The runtime must index its own release and evidence.
    actor = {**ACTOR, "tenant": f"synthetic-runtime-{uuid4()}", "permissions": ["*"]}
    with transaction(actor) as db:
        desks = {kind: _deploy(db, kind) for kind in ("web", "tracker", "nudger")}
        runtime.configure(db, desks["tracker"], "HANDOFF", next_desk_id=desks["nudger"])
    return actor, desks


@pytest.fixture
def session(provisioned):
    actor, desks = provisioned
    with transaction(actor) as db, db.conn.transaction(force_rollback=True):
        yield db, desks


def _waiting_ticket(db, desks):
    tracker = runtime.run(db, desks["tracker"], "test-status")
    nudger = db.get("run", tracker["next_run_id"])
    assert nudger["parent_id"] == tracker["id"]
    assert tracker["model_calls"] == nudger["model_calls"] == 0
    assert [r["decision"] for r in tracker["result"]["rows"]] == [
        "READY_TO_SIGN", "WAITING", "BLOCKED", "REVIEW",
    ]
    tickets = db.all("approval")
    assert len(tickets) == 1 and tickets[0]["run_id"] == nudger["id"]
    item = tickets[0]
    assert item["revision"] == "RA-024@5" and item["status"] == "PENDING"
    assert item["source_handoff"] == tracker["result"]["handoff"][0]
    return item["id"]


def test_changed_authoritative_source_rejects_old_tab(session):
    db, desks = session
    key = _waiting_ticket(db, desks)
    db.put("source", {"id": "tracker", "scenario": "p024_changed"})
    denied = runtime.resolve(db, key, "APPROVE")
    assert denied["status"] == "STALE_ACTION"
    assert db.get("approval", key)["status"] == "STALE_ACTION"
    assert not db.all("outbox") and not db.all("receipt")
    refreshed = runtime.run(db, desks["tracker"], "refresh-v6")
    decision = next(r for r in refreshed["result"]["rows"] if r["case_ref"] == "P-024")
    assert decision["revision"] == "RA-024@6" and decision["decision"] == "REVIEW"
    assert not refreshed["result"]["handoff"]
    db.put("source", {"id": "tracker", "scenario": "p024_ready"}, replace=True)
    verified = runtime.run(db, desks["tracker"], "refresh-ready")
    assert next(r["decision"] for r in verified["result"]["rows"] if r["case_ref"] == "P-024") == "READY_TO_SIGN"


def test_revoke_risk_prevents_dependent_delivery_only(session):
    db, desks = session
    key = _waiting_ticket(db, desks)
    runtime.resolve(db, key, "APPROVE")
    assert knowledge.revoke(db.conn, db.scope, "risk.read@2")["revoked"]
    with pytest.raises(Rejected, match="REVOKED"):
        runtime.run(db, desks["tracker"], "revoked")
    runtime.dispatch(db)
    assert db.get("outbox", key)["status"] == "REVOKED" and not db.all("receipt")
    unaffected = runtime.run(db, desks["web"], "web")
    assert unaffected["status"] == "OK" and len(unaffected["result"]["drafts"]) == 2


def test_deny_read_or_delivery_permission_on_existing_release(session):
    db, desks = session
    key = _waiting_ticket(db, desks)
    db.put("grant", {"id": "risk.read@2", "denied": True})
    with pytest.raises(Rejected, match="PERMISSION_REQUIRED"):
        runtime.run(db, desks["tracker"], "denied")
    with pytest.raises(Rejected, match="PERMISSION_REQUIRED"):
        runtime.resolve(db, key, "APPROVE")
    db.put("grant", {"id": "risk.read@2", "denied": False}, replace=True)
    runtime.resolve(db, key, "APPROVE")
    db.put("grant", {"id": "send", "denied": True})
    runtime.dispatch(db)
    assert db.get("outbox", key)["status"] == "APPROVER_FORBIDDEN"
    assert not db.all("receipt")


def test_approved_ticket_is_rechecked_immediately_before_dispatch(session):
    db, desks = session
    key = _waiting_ticket(db, desks)
    runtime.resolve(db, key, "APPROVE")
    db.put("source", {"id": "tracker", "scenario": "p024_changed"})
    runtime.dispatch(db)
    assert db.get("outbox", key)["status"] == "STALE_ACTION"
    assert not db.all("receipt")


def test_duplicate_run_review_and_dispatch_are_idempotent_per_channel(session):
    db, desks = session
    first = runtime.run(db, desks["web"], "same-period")
    duplicate = runtime.run(db, desks["web"], "same-period")
    assert duplicate["id"] == first["id"] and len(db.all("run")) == 1
    with pytest.raises(Rejected, match="IDEMPOTENCY_MISMATCH"):
        runtime.run(db, desks["web"], "same-period", scenario="b_offline")
    keys = {row["channel"]: row["id"] for row in db.all("approval")}
    assert set(keys) == {"Gmail", "Telegram"}
    gmail = keys["Gmail"]
    with pytest.raises(Rejected, match="TARGET_DENIED"):
        runtime.resolve(db, gmail, "EDIT", target="recipient@outside.invalid")
    runtime.resolve(db, gmail, "APPROVE")
    with pytest.raises(Rejected, match="CONSUMED"):
        runtime.resolve(db, gmail, "APPROVE")
    assert len(db.all("outbox")) == 1
    runtime.dispatch(db)
    runtime.dispatch(db)
    assert db.get("approval", gmail)["status"] == "SENT"
    assert db.get("approval", keys["Telegram"])["status"] == "PENDING"
    assert [(item["id"], item["mode"]) for item in db.all("receipt")] == [(gmail, "FIXTURE")]
    assert runtime.run(db, desks["web"], "next-period")["status"] == "NO_CHANGE"


def test_unknown_delivery_is_terminal_until_reconciled(session):
    db, desks = session
    key = _waiting_ticket(db, desks)
    deferred = runtime.resolve(db, key, "DEFER")
    assert deferred["status"] == "DEFERRED"
    amended = runtime.resolve(db, key, "EDIT", body="P-024 · Please provide an update.")
    assert amended["id"] != key and db.get("approval", key)["status"] == "REPLACED"
    with pytest.raises(Rejected, match="CONSUMED"):
        runtime.resolve(db, key, "APPROVE")
    runtime.resolve(db, amended["id"], "APPROVE")
    runtime.dispatch(db, acknowledged=False)
    runtime.dispatch(db, acknowledged=True)
    assert db.get("approval", amended["id"])["status"] == "DELIVERY_UNKNOWN"
    assert not db.all("receipt")


def test_loop_incompatible_handoff_and_detachment_block_dispatch(session):
    db, desks = session
    with pytest.raises(Rejected, match="INVALID_CHAIN"):
        runtime.configure(db, desks["nudger"], "HANDOFF", next_desk_id=desks["tracker"])
    with pytest.raises(Rejected, match="HANDOFF_SCHEMA"):
        runtime.configure(db, desks["web"], "HANDOFF", next_desk_id=desks["nudger"])
    key = _waiting_ticket(db, desks)
    runtime.configure(db, desks["tracker"], "HANDOFF", next_desk_id=None)
    assert runtime.resolve(db, key, "APPROVE")["status"] == "STALE_ACTION"
    assert not db.all("outbox")


def test_local_schedule_is_deduplicated_and_rechecks_permissions(session):
    db, desks = session
    with pytest.raises(Rejected, match="INVALID_TIMEZONE"):
        runtime.configure(db, desks["tracker"], "SCHEDULE", schedule="08:00", timezone="Invalid/Zone")
    runtime.configure(db, desks["tracker"], "SCHEDULE", schedule="08:00", timezone="Asia/Ho_Chi_Minh")
    utc = datetime(2026, 1, 14, tzinfo=timezone.utc)
    runtime.scheduled(db, utc.replace(minute=59))
    assert not db.all("slot")
    runtime.scheduled(db, utc.replace(hour=1))
    runtime.scheduled(db, utc.replace(hour=1, minute=1))
    assert len(db.all("slot")) == 1 and len(db.all("run")) == 2 and len(db.all("approval")) == 1
    db.put("grant", {"id": "risk.read@2", "denied": True})
    runtime.scheduled(db, utc.replace(day=15, hour=1))
    assert len(db.all("slot")) == 2 and len(db.all("run")) == 2
    assert any(item["outcome"] == "PERMISSION_REQUIRED" for item in db.all("slot"))
