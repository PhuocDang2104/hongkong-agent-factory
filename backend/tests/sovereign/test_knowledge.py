"""Isolated staging tests against the real app role, PostgreSQL, SeaweedFS and Neo4j."""
import os
from uuid import uuid4

import pytest

from factory.domain.errors import Rejected

pytest.importorskip("boto3")
from factory.sovereign import knowledge as kg  # noqa: E402
from factory.sovereign import knowledge_graph as projection  # noqa: E402
from factory.sovereign.db import ACTOR, transaction  # noqa: E402

pytestmark = pytest.mark.skipif(not os.getenv("ATOMS_TEST_DSN_FILE"), reason="Requires isolated ATOMS stack")


@pytest.fixture()
def actor():
    return ACTOR | {"tenant": f"synthetic-{uuid4()}"}


def test_projection_real_neo4j_paging_outbox_and_fallback(actor, monkeypatch):
    from factory.sovereign.compiler import compile_workflow, workflow
    with transaction(actor) as session:
        conn = session.conn
        assert kg.bootstrap(conn, actor)["created"]
        assert not kg.bootstrap(conn, actor)["created"]
        assert kg.graph(conn, actor, q="SmartVoice", kind="Skill")["nodes"]
        # Repeated QA deployments should not crowd other capabilities off the page.
        tracker = compile_workflow(workflow("tracker"))
        for _ in range(3):
            latest = session.put("release", tracker | {
                "id": str(uuid4()), "desk_id": str(uuid4()), "version": 1,
                "title": "Supplier Status Tracker", "dependencies": [],
            })
            kg.index_release(conn, actor, latest)
            kg.set_active(conn, actor, latest["desk_id"], latest["id"])
        preset = kg.index_preset(conn, actor, {
            "id": str(uuid4()), "version": 1, "title": "Waiting gate review",
            "skill": "reconcile@2", "tool": "risk.read@2",
        })
        assert kg.graph(conn, actor)["pending"] == 1
        assert kg.drain(conn, actor)["indexed"] > 0
        assert kg.drain(conn, actor)["indexed"] == 0
        full = kg.graph(conn, actor, limit=200)
        assert full["source"] == "NEO4J"
        assert len(full["nodes"]) > 60
        mobile = kg.graph(conn, actor, limit=12)["nodes"]
        assert mobile == full["nodes"][:12]
        assert {"Agent", "Skill", "Tool", "Workflow"} <= {n["kind"] for n in mobile}
        assert {"Tool:risk.read@2", "Skill:output@1", "Release:" + latest["id"]} <= {
            n["id"] for n in mobile
        }
        desktop = kg.graph(conn, actor, limit=36)
        assert desktop["nodes"] == full["nodes"][:36]
        agents = [n["label"] for n in desktop["nodes"] if n["kind"] == "Agent"]
        assert len(agents) == len(set(agents)) == 4
        assert sum(n["kind"] == "Skill" for n in desktop["nodes"]) >= 10
        hub = [e for e in desktop["edges"] if e["type"] == "USES" and e["target"] == "Skill:output@1"]
        assert len(hub) == 4
        assert {n["id"] for n in desktop["nodes"]} == {
            e[side] for e in desktop["edges"] for side in ("source", "target")
        }
        local = kg.graph(conn, actor, focus="Tool:risk.read@2", depth=4)
        repeated = [n for n in local["nodes"] if n["label"] == "Supplier Status Tracker"]
        assert len({n["nickname"] for n in repeated}) == len(repeated) == 4
        assert preset["id"] in {n["id"] for n in local["usage"]}
        assert {"Release:tracker@3", "Release:nudger@5", "Desk:tracker", "Desk:nudger"} <= {
            n["id"] for n in local["impact"]
        }
        assert {"source": "Workflow:wf.status@4", "type": "USES",
                "target": "Skill:reconcile@2"} in local["edges"]
        assert [n["id"] for n in kg.graph(conn, actor, q="risk.read", kind="Tool")["nodes"]] == [
            "Tool:risk.read@2"
        ]
        first = kg.graph(conn, actor, limit=40)
        second = kg.graph(conn, actor, offset=40, limit=40)
        assert first["more"] and first["nodes"] + second["nodes"] == full["nodes"][:80]
        assert {e["source"] for e in second["edges"]} & {n["id"] for n in first["nodes"]}
        assert not kg.backfill(conn, actor)["pending"]
        assert kg.graph(conn, actor, limit=200)["edges"] == full["edges"]

    with transaction(actor) as session:
        conn = session.conn
        with monkeypatch.context() as m:
            def fail(*args, **kwargs):
                raise projection.GraphOffline()
            m.setattr(projection, "_tx", fail)
            assert kg.graph(conn, actor)["source"] == "POSTGRES"
            kg.set_active(conn, actor, "tracker", None)
            assert kg.drain(conn, actor)["pending"]
            assert "Desk:tracker" not in {n["id"] for n in kg.impact(conn, actor, "risk.read@2")}
        assert not kg.drain(conn, actor)["pending"]
        assert kg.graph(conn, actor)["source"] == "NEO4J"
        kg.set_active(conn, actor, "tracker", "tracker@3")
        assert not kg.release_blocked(conn, actor, "tracker@3")
        assert kg.revoke(conn, actor, "risk.read@2")["revoked"]
        assert kg.release_blocked(conn, actor, "tracker@3")
        assert kg.release_blocked(conn, actor, "nudger@5")
        assert not kg.release_blocked(conn, actor, "web@1")
        assert kg.release_blocked(conn, actor, "tracker@unknown")
        with pytest.raises(Rejected, match="REVOKED"):
            kg.set_active(conn, actor, "tracker", "tracker@3")
        assert not kg.drain(conn, actor)["pending"]
        assert not any(row["id"] == "Tool:risk.read@2" for row in kg.search(conn, actor, "risk.read@2"))
    with transaction(actor | {"user": "other"}) as other:
        assert kg.revoked(other.conn, other.scope, "risk.read@2")
        assert not kg.revoked(other.conn, other.scope, "risk.read@1")


def test_versioned_object_acl_reference_only_and_tombstone(actor):
    payload = dict(layer="business", source="policy", record_key="P-124", version="4",
                   location="https://fixture.invalid/page?token=secret", required=["risk.read@2"],
                   text="Compliance guide\nEmail: test@example.invalid\nAPI_KEY: test-secret")
    with transaction(actor) as s:
        c = s.conn
        created = kg.ingest(c, actor, **payload)
        aid = created["artifact_id"]
        assert kg.ingest(c, actor, **payload)["artifact_id"] == aid
        assert created["location"] == "https://fixture.invalid/page"
        assert not kg.artifact(c, actor, aid).endswith(b"test-secret")
        assert b"@example" not in kg.artifact(c, actor, aid)
        direct = kg.ingest(c, actor, **(payload | {"record_key": "P-127", "reference_only": True}))
        assert not direct["artifact_id"]
        assert not c.execute("SELECT 1 FROM kg_chunk WHERE id=%s", (direct["id"],)).fetchone()
        assert kg.search(c, actor, "P-124")[0]["id"] == created["id"]
        assert kg.drain(c, actor)["indexed"] == 1
        row = kg.search(c, actor, "compliance")[0]
        assert row["artifact_id"] == aid and row["part"] == 0
        assert row["source"] == "policy" and row["version"] == "4"
        assert not kg.search(c, actor | {"permissions": []}, "compliance")
        assert kg.artifact(c, actor | {"permissions": []}, aid) is None
        assert not kg.graph(c, actor | {"permissions": []}, kind="Source")["nodes"]
        with pytest.raises(Rejected, match="SCOPE_MISMATCH"):
            kg.artifact(c, actor | {"role": "intruder"}, aid)
        with pytest.raises(Rejected, match="SOURCE_VERSION_CONFLICT"):
            kg.ingest(c, actor, **(payload | {"text": "replacement"}))
        # A corrupted object can never be served from a valid PostgreSQL reference.
        class Corrupt:
            def read(self, key, version):
                return b"incorrect body"
        with pytest.raises(Rejected, match="DIGEST_MISMATCH"):
            kg.artifact(c, actor, aid, Corrupt())

    for key in ("tenant", "team", "role", "user"):
        other = actor | {key: f"other-{uuid4()}"}
        with transaction(other) as s:
            assert s.conn.execute("SELECT count(*) AS n FROM kg_document").fetchone()["n"] == 0
            assert not kg.search(s.conn, other, "P-124")
            assert kg.artifact(s.conn, other, aid) is None
            assert not kg.graph(s.conn, other)["nodes"]

    with transaction(actor) as s:
        kg.retire(s.conn, actor, created["id"])
        assert kg.artifact(s.conn, actor, aid) is None
        assert not kg.search(s.conn, actor, "P-124")
        assert not kg.backfill(s.conn, actor)["pending"]
        assert not s.conn.execute("SELECT 1 FROM kg_chunk WHERE id=%s", (created["id"],)).fetchone()
        with pytest.raises(Rejected, match="SOURCE_VERSION_CONFLICT"):
            kg.ingest(s.conn, actor, **payload)


def test_rollback_never_enqueues_uncommitted_versions(actor):
    with pytest.raises(RuntimeError):
        with transaction(actor) as s:
            kg.ingest(s.conn, actor, layer="memory", source="monitor", record_key="A", version="9",
                      reference_only=True)
            raise RuntimeError("fixture rollback")
    with transaction(actor) as s:
        assert not kg.graph(s.conn, actor)["pending"]
        assert not kg.graph(s.conn, actor)["nodes"]


def test_live_handoff_rebinds_only_active_releases_and_keeps_history(actor):
    from factory.sovereign.compiler import compile_workflow, workflow
    from factory.sovereign.examples import snapshot
    from factory.sovereign.execution import execute
    with transaction(actor) as session:
        conn = session.conn
        for kind, rid, version in (("tracker", "r1", 1), ("nudger", "n1", 1), ("nudger", "n2", 2)):
            compiled = compile_workflow(workflow(kind))
            kg.index_release(conn, actor, compiled | {
                "id": rid, "desk_id": kind, "title": kind, "version": version, "dependencies": [],
            })
            if version == 1:
                kg.set_active(conn, actor, kind, rid)
        kg.sync_handoffs(conn, actor, [
            {"id": "tracker", "next_desk_id": "nudger", "active_release_id": "r1"},
            {"id": "nudger", "active_release_id": "n1"},
        ])
        assert "Release:n1" in {n["id"] for n in kg.impact(conn, actor, "risk.read@2")}
        kg.set_active(conn, actor, "nudger", "n2")
        assert not kg.drain(conn, actor)["pending"]
        local = kg.graph(conn, actor, focus="Release:r1", depth=1)
        assert local["source"] == "NEO4J"
        assert {e["source"] for e in local["edges"] if e["type"] == "DEPENDS_ON"} == {"Release:n2"}
        for scenario in ("default", "p024_changed"):
            result = execute(compile_workflow(workflow("tracker")), snapshot("tracker", scenario))
            kg.index_run(conn, actor, {
                "id": scenario, "kind": "tracker", "release_id": "r1", "result": result, "status": "DONE",
            })
        assert {n["version"] for n in kg.graph(conn, actor, kind="Source", q="RA-024")["nodes"]} == {"5", "6"}
        kg.revoke(conn, actor, "risk.read@2")
        assert kg.release_blocked(conn, actor, "n2")
        assert not kg.release_blocked(conn, actor, "n1")
        with pytest.raises(Rejected, match="REVOKED"):
            kg.set_active(conn, actor, "nudger", "n1")
        assert kg.release_blocked(conn, actor, "n2")
        assert not kg.graph(conn, actor, kind="Source", q="RA-024")["nodes"]
        assert not kg.graph(conn, actor, kind="Case", q="P-024")["nodes"]
        kg.sync_handoffs(conn, actor, [])
        assert not kg.release_blocked(conn, actor, "n2")


def test_knowledge_real_run_lineage_and_benchmark(actor):
    from factory.sovereign.compiler import compile_workflow, workflow
    from factory.sovereign.examples import snapshot
    from factory.sovereign.execution import execute
    with transaction(actor) as s:
        c = s.conn
        kg.bootstrap(c, actor)
        for kind, release in (("web", "web@1"), ("tracker", "tracker@3"), ("nudger", "nudger@5")):
            compiled = compile_workflow(workflow(kind))
            result = execute(compiled, snapshot(kind))
            run = {"id": str(uuid4()), "kind": kind, "release_id": release,
                   "status": "COMPLETE", "result": result}
            first = kg.index_run(c, actor, run)
            assert first["evidence"]
            assert first == kg.index_run(c, actor, run)
        assert not kg.drain(c, actor)["pending"]
        local = kg.graph(c, actor, focus="Source:risk:RA-024@5", depth=2)
        assert {"SUPPORTED_BY", "READ"} <= {e["type"] for e in local["edges"]}
        assert {r["record_key"] for r in kg.search(c, actor, "B-18@2", mode="graphrag")} >= {"B-18"}
        results = kg.benchmark(c, actor)
        assert set(results) == {"keyword", "hybrid", "kg", "graphrag"}
        assert results["hybrid"]["tool_recall_at_5"] >= .5
        print("ATOMS retrieval sample", results)
