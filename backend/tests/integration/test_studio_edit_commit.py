"""Only the isolated Unix socket of a disposable QA database is accepted here."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from uuid import uuid4

import pytest
from sqlalchemy import create_engine, event, text

from factory.adapters.sql.studio import PgStudio
from factory.application.ports.studio import PROCUREMENT, SUPPLIER, Change, Conflict, SupplierConfig, TrackerCommand
from factory.application.services.edit_batch import VerifiedEdits
from factory.application.services.workflow_assistant import Question

SESSION = "session:" + SUPPLIER
SOCKET = "/tmp/tracker-qa"
pytestmark = pytest.mark.skipif(not Path(SOCKET, ".s.PGSQL.5432").is_socket(), reason="Isolated PostgreSQL QA only")


@pytest.fixture()
def workspace():
    engine = create_engine("postgresql+psycopg://studio_editor@/studio?host=" + SOCKET, hide_parameters=True)
    db = PgStudio(engine, edits=VerifiedEdits())
    sandbox = uuid4()
    auth = (PROCUREMENT, db.issue(PROCUREMENT, sandbox))
    spec = dict(title="Synthetic", fields=[{"name": "Status", "type": "text"}], layout="Table",
                formula="Sum", accent="teal", search=True, csv=True, summary=True)
    session = dict(id=SUPPLIER, versions=[dict(request="Track waits", spec=spec, started=1, checkpoints=[])],
                   messages=[])
    db.commit(*auth, Change(id=uuid4(), base=0, items={SESSION: session}))
    yield db, auth, sandbox
    engine.dispose()


def offer(db, auth, limit=3):
    view = db.read(*auth, -1)
    question = Question(desk=SUPPLIER, prompt=f"Max {limit}", lang="en", editVersion=2, baseRevision=view["version"])
    response = db.edits.propose(*auth, view, question, [{"target": "limit", "value": limit}])
    assert response["preview"]["after"]["rows"] == limit
    return Change(id=uuid4(), base=view["version"], items={}, editVersion=2, proposalRef=response["proposalRef"])


def test_concurrent_apply_is_atomic(workspace):
    db, auth, _ = workspace
    first, second = offer(db, auth), offer(db, auth, 5)

    def attempt(change):
        try:
            return db.commit(*auth, change)
        except Conflict:
            return "conflict"

    with ThreadPoolExecutor(max_workers=2) as pool:
        result = list(pool.map(attempt, [first, second]))
    assert result.count(2) == result.count("conflict") == 1
    snapshot = db.read(*auth, -1)
    items = snapshot["items"]
    value = [3, 5][result.index(2)]
    confirmed = [first, second][result.index(2)]
    assert snapshot["version"] == items["trackerEdit"]["savedRevision"] == 2
    assert items["supplierConfig"]["limit"] == value
    assert f"limit set {value}" in items[SESSION]["versions"][-1]["intent"]["decisions"]["logic"]["detail"]
    assert len(items[SESSION]["messages"]) == 2
    assert "tracker" not in items and not snapshot["history"]
    assert db.commit(*auth, confirmed) == 2
    assert db.read(*auth, -1) == snapshot
    assert attempt(confirmed.model_copy(update={"base": 2})) == "conflict"
    with db.transaction(*auth) as (conn, _, _):
        assert conn.scalar(text("SELECT count(*) FROM shared.supplier_outbox")) == 0


def test_failed_write_rolls_back_and_same_id_can_be_retried(workspace):
    db, auth, _ = workspace
    change = offer(db, auth)
    before = db.read(*auth, -1)

    def fail_session(conn, cursor, statement, params, context, many):
        if "INSERT INTO shared.item" in statement and params.get("key") == SESSION:
            raise RuntimeError("test rollback")

    event.listen(db.engine, "before_cursor_execute", fail_session)
    with pytest.raises(RuntimeError, match="test rollback"):
        db.commit(*auth, change)
    event.remove(db.engine, "before_cursor_execute", fail_session)
    assert db.read(*auth, -1) == before
    assert db.commit(*auth, change) == db.commit(*auth, change) == 2


def test_other_session_workspace_and_raw_bypass_cannot_confirm(workspace):
    db, auth, sandbox = workspace
    change = offer(db, auth)
    other = db.issue(PROCUREMENT, sandbox)
    with pytest.raises(Conflict):
        db.commit(PROCUREMENT, other, change)
    with pytest.raises(Conflict):
        db.commit(*auth, change.model_copy(update={"proposalRef": "invalid-token"}))
    for version in [None, 2]:
        direct = Change(id=uuid4(), items={"supplierConfig": SupplierConfig(limit=3).model_dump()},
                        base=1, editVersion=version)
        with pytest.raises(Conflict):
            db.commit(*auth, direct)
    with pytest.raises(Conflict):
        db.tracker(*auth, TrackerCommand(mutation=uuid4(), revision=0, action="preview",
                                        config=SupplierConfig(limit=3)))
    assert db.commit(*auth, change) == 2
    with pytest.raises(Conflict):
        db.commit(PROCUREMENT, other, change)


def test_locked_review_and_readback_mismatch_fail_closed(workspace, monkeypatch):
    db, auth, _ = workspace
    change = offer(db, auth)
    original = db._edit_items

    def altered(conn, account):
        items = original(conn, account)
        if "trackerEdit" in items:
            items["supplierConfig"]["limit"] += 1
        return items

    monkeypatch.setattr(db, "_edit_items", altered)
    with pytest.raises(Conflict):
        db.commit(*auth, change)
    assert db.read(*auth, -1)["version"] == 1
    db.tracker(*auth, TrackerCommand(mutation=uuid4(), revision=0, action="preview", config=SupplierConfig()))
    db.tracker(*auth, TrackerCommand(mutation=uuid4(), revision=1, action="run"))
    view = db.read(*auth, -1)
    assert view["items"]["tracker"]["phase"] == "review"
    with pytest.raises(Conflict):
        db.commit(*auth, change.model_copy(update={"base": view["version"]}))
    assert db.read(*auth, -1) == view


def test_http_lost_ack_retry_returns_the_same_verified_receipt(workspace, monkeypatch):
    from fastapi.testclient import TestClient
    from factory.entrypoints.atomix import app

    db, auth, sandbox = workspace
    monkeypatch.setattr(app.state, "studio", db, raising=False)
    headers = {"X-Atoms-Account": PROCUREMENT, "X-Atoms-Client": "studio", "X-Atoms-Sandbox": str(sandbox)}
    client = TestClient(app, base_url="https://testserver", headers=headers)
    url = "/api/v1/studio/"
    client.post(url+"login", json={"username": auth[0], "password": "atoms-demo"}).raise_for_status()
    result = client.post(url+"assist", json=dict(desk=SUPPLIER, prompt="settings", lang="en",
                         editVersion=2, baseRevision=1, formEdits=[dict(target="reminderDays", value=14)])).json()
    payload = dict(base=1, id=str(uuid4()), items={}, editVersion=2, proposalRef=result["proposalRef"])
    receipt = client.put(url+"workspace", json=payload).json()
    assert receipt["version"] == 2 and receipt["effectProof"]["status"] == "verified"
    assert receipt == client.put(url+"workspace", json=payload).json()
    assert client.put(url+"workspace", json=payload | {"id": str(uuid4())}).status_code == 409
    stored = client.get(url+"workspace").json()["items"]
    assert stored["trackerEdit"]["confirmationDigest"] == receipt["effectProof"]["confirmationDigest"]
    assert stored["trackerEdit"]["preview"]["after"]["drafts"] == 5
    assert stored["supplierConfig"]["reminderDays"] == 14
    assert "AR-" not in str(receipt)


def test_successive_edits_retain_scoped_facts_and_authored_notes(workspace):
    db, auth, _ = workspace

    def apply(text, field, value):
        view = db.read(*auth, -1)
        question = Question(desk=SUPPLIER, prompt=text, lang="en", editVersion=2, baseRevision=view["version"])
        response = db.edits.propose(*auth, view, question, [{"target": field, "value": value}])
        change = Change(id=uuid4(), base=view["version"], items={}, editVersion=2, proposalRef=response["proposalRef"])
        db.commit(*auth, change)
        return db.read(*auth, -1)["items"][SESSION]["versions"][-1]["intent"]

    first = apply("Limit to 6 rows", "limit", 6)
    second = apply("Remind from 16 days", "reminderDays", 16)
    assert "limit set 6" in second["decisions"]["logic"]["detail"]
    assert "reminderDays set 16" in second["decisions"]["logic"]["detail"]
    assert second["parameterFacts"]["filter.limit"] == first["parameterFacts"]["filter.limit"]
    view = db.read(*auth, -1)
    session = view["items"][SESSION]
    note = dict(status="user", detail="Retain source links for every dashboard row.", revised=True)
    session["versions"][-1]["intent"]["decisions"]["logic"] = note
    db.commit(*auth, Change(id=uuid4(), base=view["version"], items={SESSION: session}))
    last = apply("Limit to 5 rows", "limit", 5)
    assert last["decisions"]["logic"] == note
    assert last["parameterFacts"]["gmail.reminderDays"] == second["parameterFacts"]["gmail.reminderDays"]
    assert last["parameterFacts"]["filter.limit"]["value"] == 5
    assert last["parameterFacts"]["filter.limit"]["revision"] == 5
    assert set(last["parameterFacts"]) == {"filter.limit", "gmail.reminderDays"}
    view = db.read(*auth, -1)
    forged = view["items"][SESSION]
    forged["versions"][-1]["intent"]["parameterFacts"]["filter.limit"]["value"] = 18
    with pytest.raises(Conflict):
        db.commit(*auth, Change(id=uuid4(), base=view["version"], items={SESSION: forged}))
    assert db.read(*auth, -1)["items"][SESSION]["versions"][-1]["intent"] == last
