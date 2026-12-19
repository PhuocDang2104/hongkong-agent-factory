import os
from pathlib import Path
from uuid import uuid4
from types import SimpleNamespace
import pytest
from sqlalchemy.exc import DBAPIError
from factory.adapters.sql.uow import SqlUnitOfWork
from factory.domain.errors import Rejected
from factory.application.services.access import access
from datetime import datetime, timezone


def db(role):
    return SqlUnitOfWork(
        Path("/qa/" + role + "url").read_text(), SimpleNamespace(tenant="harbour", team="trade_ops")
    )


def test_pool_rls():
    unit = db("api")
    with unit() as r:
        assert len(r.rows("cases", dataset="trade_hk")) == 4
        assert not r.query(
            "select rolsuper or rolbypassrls as bypass from pg_roles where rolname=current_user"
        )[0]["bypass"]
    for tenant, team in [("island", "trade_ops"), ("harbour", "other")]:
        unit.settings.tenant, unit.settings.team = tenant, team
        with unit() as r:
            assert not r.rows("cases")
            assert not r.rows("documents")
            assert not r.rows("effects")
        with pytest.raises(DBAPIError), unit() as r:
            r.add(
                "audit_log",
                tenant_id="harbour",
                team_id="trade_ops",
                actor="test",
                action="test",
                policy_version="test",
                trace_id="x",
                reason="test",
            )
    unit.settings.tenant, unit.settings.team = "harbour", "trade_ops"
    with unit() as r:
        assert len(r.rows("cases", dataset="trade_hk")) == 4


def test_grant_revocation_rolls_back():
    class Undo(Exception):
        pass

    with pytest.raises(Undo), db("api")() as r:
        g = r.find("grants", principal="checker", action="decide")
        now = datetime(2026, 12, 15, 1, 0, tzinfo=timezone.utc)
        r.change("grants", g["id"], revoked_at=now)
        with pytest.raises(Rejected, match="ACCESS_REVOKED"):
            access(r, "checker", "decide", now)
        raise Undo()


def test_expired_lease_reclaimed():
    class Undo(Exception):
        pass

    with pytest.raises(Undo), db("worker")() as r:
        row = r.add("jobs", actor="maker", step_key=str(uuid4()), payload={"type": "test"})
        first = next(j for j in r.claim() if j["id"] == row["id"])
        assert r.leased(first)
        r.query(
            "UPDATE jobs SET lease_until=now()-interval '50 seconds' WHERE id=:id RETURNING id",
            id=row["id"],
        )
        second = next(j for j in r.claim() if j["id"] == row["id"])
        assert not r.leased(first) and r.leased(second)
        assert second["attempt"] == 2
        raise Undo()


def test_four_cases():
    with db("api")() as r:
        assert not r.rows("drafts", case_run_id=r.find("case_runs", case_id="TF-1050")["id"])
        assert not r.rows("drafts", case_run_id=r.find("case_runs", case_id="TF-1047")["id"])
        for ref, kind in [("TF-1047", "review_task"), ("TF-1050", "internal_task")]:
            assert len(r.rows("tasks", case_id=ref, task_kind=kind)) == 1
        if os.environ.get("FINAL") == "1":
            assert len(r.rows("effects", case_id="TF-1044")) == 1
            assert not r.rows("effects", case_id="TF-1041")
            assert len(r.rows("tasks", case_id="TF-1041", task_kind="review_task")) == 1
            assert len(r.rows("tasks", case_id="AR-8026")) == 1
            assert not r.rows("tasks", case_id="AR-0632")
            print(
                "TF-1041 stale, TF-1044 1 receipt, TF-1047 1 review, TF-1050 1 internal task. Day 9 skipped, day 10 1 task."
            )
