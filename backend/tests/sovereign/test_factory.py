"""Integration checks use the staging application role, including real checkpoint RLS."""

import os
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

import pytest

from factory.domain.errors import Rejected

pytest.importorskip("langgraph.checkpoint.postgres")
from fastapi.testclient import TestClient  # noqa: E402
from factory.entrypoints import sovereign as api  # noqa: E402
from factory.sovereign import builder, runtime  # noqa: E402
from factory.sovereign.db import ACTOR, transaction  # noqa: E402

pytestmark = pytest.mark.skipif(not os.getenv("ATOMS_TEST_DSN_FILE"), reason="Staging only")


@pytest.fixture()
def scope():
    return ACTOR | {"tenant": "qa-" + str(uuid4())}


def test_five_department_agents_share_one_job_and_handoff(scope):
    from factory.sovereign.departments import DEPARTMENTS, OWNER

    with transaction(scope) as db:
        graph = builder.build_graph(db)
        assert set(graph.nodes) - {"__start__", "__end__", "CONFIRM", "PROPOSE", "BUILD", "TESTED"} == {
            "product_business", "architecture", "engineering", "quality_risk", "operations"}
        job = builder.propose(db, None, "web without an LLM")
        thread = job["thread"]

    for action in ("CONFIRM", "PROPOSE", "TEST", "APPROVE"):
        with transaction(scope) as db:
            job = builder.decide(db, job["id"], job["version"], action)
            assert job["thread"] == thread
    artifacts = job["artifacts"]
    assert len({a["context_id"] for a in artifacts.values()}) == 5
    for version, (department, spec) in enumerate(DEPARTMENTS.items(), 1):
        group = [artifacts[role] for role in spec["tasks"]]
        assert {a["version"] for a in group} == {version}
        assert {a["department"] for a in group} == {department}
        assert len({a["context_id"] for a in group}) == 1
    assert artifacts["Ava"]["value"]["requirements"] == artifacts["Iris"]["checksum"]
    assert job["plan"]["contract"] == artifacts["Owen"]["value"]
    assert artifacts["Mia"]["value"]["columns"] == job["plan"]["contract"]["fields"]
    assert set(artifacts["Jude"]["value"]["checksums"]) == set(OWNER) - {"Jude"}
    with transaction(scope) as db:
        events = [api.task_event(e) for e in db.events(job["id"]) if e["status"] == "DONE"]
        assert [e["role"] for e in events] == list(OWNER)
        assert all(e["department"] == OWNER[e["role"]] for e in events)
        revised = builder.revise(db, job["id"], job["version"], query="Only universities")
        assert revised["thread"] != thread and revised["phase"] == "BUILD"
        assert set(revised["artifacts"]) == set(OWNER) - {"Theo", "Zara", "Jude"}
        for name, row in revised["artifacts"].items():
            assert (row["context_id"] == artifacts[name]["context_id"]) == (name in ("Iris", "Ava"))


def test_resume_legacy_parallel_workers_at_build(scope):
    from langgraph.checkpoint.postgres import PostgresSaver
    from langgraph.graph import START, StateGraph
    from langgraph.types import interrupt
    from factory.sovereign.departments import BuildState

    with transaction(scope) as db:
        job = builder.propose(db, None, "web without an LLM")
        builder.decide(db, job["id"], 1, "CONFIRM")
        job = builder.decide(db, job["id"], 2, "PROPOSE")
        # Recreate the old join channel on a separate thread. No copy of the old
        # builder is needed to exercise its interrupted checkpoint format.
        job["thread"] = str(uuid4())
        for row in job["artifacts"].values():
            row.pop("department")
            row.pop("context_id")
        db.put("job", job, replace=True)
        legacy = StateGraph(BuildState)
        workers = ["Mia", "Kai", "Nova"]
        for name in workers:
            legacy.add_node(name, lambda state: {"artifacts": {}})
            legacy.add_edge(START, name)
        legacy.add_node("BUILD", lambda state: {"answer": interrupt({"phase": "BUILD"})})
        legacy.add_edge(workers, "BUILD")
        graph = legacy.compile(checkpointer=PostgresSaver(db.conn))
        state = graph.invoke({"job": job, "artifacts": job["artifacts"], "compiled": builder.compile_job(job)},
                             db.thread("factory", job["thread"]), durability="sync")
        assert state["__interrupt__"][0].value["phase"] == "BUILD"

    with transaction(scope) as db:
        tested = builder.decide(db, job["id"], 3, "TEST")
        assert tested["thread"] == job["thread"] and tested["phase"] == "TESTED"
        assert tested["reports"]["Theo"]["passed"] and "Jude" not in tested["artifacts"]
        assert builder.decide(db, job["id"], 4, "APPROVE")["phase"] == "APPROVED"


def test_checkpoint_scope_and_two_tabs(scope):
    with transaction(scope) as db:
        job = builder.propose(db, None, "web without an LLM")
        assert job["phase"] == "CONFIRM"
    with transaction(scope | {"user": "unrelated"}) as db:
        assert db.all("job") == [] and db.events() == []
        assert not db.conn.execute("SELECT 1 FROM checkpoints.checkpoints LIMIT 1").fetchone()
    key = job["id"]

    def approve_persona():
        with transaction(scope) as db:
            try:
                return builder.decide(db, key, 1, "CONFIRM")["phase"]
            except Rejected as exc:
                return exc.code

    with ThreadPoolExecutor(max_workers=2) as workers:
        assert sorted(workers.map(lambda _: approve_persona(), range(2))) == ["PROPOSE", "VERSION_CONFLICT"]
    with transaction(scope) as db:
        assert db.conn.execute("SELECT count(*) AS n FROM checkpoints.checkpoints").fetchone()["n"] > 2
        assert len(db.all("audit")) == 1
        job = builder.decide(db, key, 2, "PROPOSE")
        assert job["phase"] == "BUILD"
        with pytest.raises(Rejected, match="APPROVAL_REQUIRED"):
            builder.deploy(db, key, 3)
        builder.decide(db, key, 3, "TEST")
        revised = builder.revise(db, key, 4, query="Only universities, remove Gmail")
        assert revised["phase"] == "BUILD" and not revised["reports"]
        with pytest.raises(Rejected, match="VERSION_CONFLICT"):
            builder.revise(db, key, 4, query="disable telegram")
        with pytest.raises(Rejected, match="INVALID_PHASE"):
            builder.decide(db, key, 5, "APPROVE")


def test_protocol_preserves_immutable_history_and_rollback(scope, monkeypatch):
    monkeypatch.setattr(api, "ACTOR", scope)
    client = TestClient(api.app, base_url="http://localhost/api/v1/")
    assert client.get("workspace").status_code == 403
    client.headers["x-atoms-actor"] = scope["user"]
    assert client.post("proposals", json={"query": "web", "tenant": "other"}).status_code == 422
    assert client.post("proposals", json={"query": "web", "command": "BUSINESS_INBOUND"}).status_code == 422
    assert client.post("proposals", json={"query": "help"}).json()["phase"] == "REVIEW"
    job = client.post("proposals", json={"query": "OCR without an LLM", "observations": [
        "Test email person@bank.invalid", "account number: 1234567890",
    ]}).json()
    assert "person@" not in str(job) and "1234567890" not in str(job)
    key = job["id"]

    def go(path, version, decision=None):
        body = {"version": version}
        if decision:
            body["decision"] = decision
        response = client.post(path, json=body)
        assert response.status_code == 200, response.text[:100]
        return response.json()

    path = f"jobs/{key}/decisions"
    steps = f"workflows/{key}/"
    go(path, 1, "CONFIRM")
    go(path, 2, "PROPOSE")
    go(steps + "tests", 3)
    go(path, 4, "APPROVE")
    first = go(steps + "deploy", 5)
    assert set(first["artifacts"]) == set(builder.OUTPUTS)
    desk, release = first["desk_id"], first["release_id"]
    run = client.post("runs", json={"desk_id": desk, "idempotency_key": "manual-v1"}).json()
    assert run["release_id"] == release and run["result"]["rows"][0]["case_ref"] == "TF-1041"
    history = client.get("workspace").json()["runs"]
    assert history[0]["id"] == run["id"] and history[0]["at"] == run["at"]
    assert history[0]["trigger"] == "manual" and history[0]["desk_id"] == desk
    with transaction(scope, write=False) as db:
        assert db.recent_runs(set()) == db.recent_runs({"other-release"}) == []
        assert db.recent_runs({release}) == [run]
    amend = {"query": "read only"}
    assert client.put(steps + "draft", json=amend, headers={"If-Match": "4"}).status_code == 412
    preview = client.put(steps + "draft", json=amend | {"preview": True}, headers={"If-Match": "6"})
    assert preview.json()["version"] == 6
    assert client.put(steps + "draft", json=amend, headers={"If-Match": "6"}).json()["version"] == 7
    go(steps + "tests", 7)
    go(path, 8, "APPROVE")
    second = go(steps + "deploy", 9)
    assert second["release_id"] != release and second["desk_id"] == desk
    assert client.post("desks/" + desk, json={"action": "DETACH"}).json()["active_release_id"] == release
    assert client.post("desks/" + desk, json={"action": "ROLLBACK",
                                              "release_id": second["release_id"]}).status_code == 200
    with transaction(scope) as db:
        assert db.all("run")[0]["release_id"] == release
        assert runtime.resolve(db, db.all("approval")[0]["id"], "APPROVE")["status"] == "STALE_ACTION"


def test_explicit_no_llm_and_offline_are_hard_gates(scope):
    class NeverCall:
        def summarize(self, kind):
            pytest.fail("Unauthorized provider call")

    with transaction(scope) as db:
        for options in ({"offline": True}, {"without_llm": True}, {"query": "web without an LLM"}):
            with pytest.raises(Rejected, match="LLM_FORBIDDEN"):
                builder.propose(db, NeverCall(), live=True, **({"query": "web"} | options))
        job = builder.propose(db, NeverCall(), "Supplier Status Tracker without an LLM")
        assert job["without_llm"]
        assert builder.decide(db, job["id"], 1, "REJECT")["phase"] == "REJECTED"
        with pytest.raises(Rejected, match="INVALID_PHASE"):
            builder.decide(db, job["id"], 2, "CONFIRM")


def test_rollback_does_not_reactivate_old_tickets(scope):
    with transaction(scope) as db:
        job = builder.propose(db, None, "Web Knowledge Monitor without an LLM")
        for action in ("CONFIRM", "PROPOSE", "TEST", "APPROVE"):
            job = builder.decide(db, job["id"], job["version"], action)
        released = builder.deploy(db, job["id"], job["version"])
        desk = released["desk_id"]
        runtime.run(db, desk, "first-run")
        ticket = db.all("approval")[0]
        runtime.configure(db, desk, "DETACH")
        runtime.configure(db, desk, "ROLLBACK", release_id=released["release_id"])
        assert runtime.resolve(db, ticket["id"], "APPROVE")["status"] == "STALE_ACTION"
        assert not db.all("outbox")


def test_query_preserves_unmentioned_canvas_options():
    from factory.sovereign.compiler import workflow

    original = workflow("web", {"gmail": False})
    updated = builder.patch_query(original, "Chỉ lấy website trường đại học và bỏ Telegram")
    assert [n["config"] for n in updated["nodes"] if n["config"]] == [
        {"university_only": True}, {"enabled": False}, {"enabled": False},
    ]
    assert updated["edges"] == original["edges"]
    assert original["nodes"][0]["config"] == {"university_only": False}
