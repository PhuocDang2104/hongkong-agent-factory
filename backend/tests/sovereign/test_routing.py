"""Offline contracts for live routing. No external calls from CI."""
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from factory.domain.errors import Rejected
from factory.sovereign import builder, gateway, runtime
from factory.sovereign.db import ACTOR, transaction
from factory.sovereign.model import assist
from factory.sovereign.model_config import ROUTES


def test_allowlist_and_reference_boundary(monkeypatch):
    monkeypatch.setattr(gateway, "call", lambda *a, **k: pytest.fail("unexpected provider call"))
    client = TestClient(gateway.app)
    for extra in [{"role": "unknown"}, {"model": "untrusted"}, {"text": "raw"},
                  {"role": "document", "codes": ["INVALID"]}, {"role": "intent", "signals": [-1]},
                  {"role": "graphrag", "codes": []}]:
        assert client.post("/normalize", json={"kind": "web", **extra}).status_code == 422
    assert set(ROUTES.values()) == {"Kimi-K3.1-Pro", "qwen/qwen3.7-plus", "qwen/qwen3-embedding-8b"}


def test_embedding_rank(monkeypatch):
    def call(path, **payload):
        assert path == "embeddings" and payload["model"] == "qwen/qwen3-embedding-8b"
        return {"data": [{"index": i, "embedding": v}
                         for i, v in enumerate([[1, 0], [0, 1], [1, 0]])]}, {}
    monkeypatch.setattr(gateway, "call", call)
    assert gateway.rank("cash", ["MS-01", "TM-13"])[0] == ["TM-13", "MS-01"]


class Recording:
    def __init__(self):
        self.roles = []

    def summarize(self, kind, role="product_business", **facts):
        self.roles.append(role)
        return {"role": role, "summary": "Review the sample.", "model": ROUTES[role],
                "mode": "LIVE", "intent": "tracker"}


def test_live_factory_and_manual_runtime():
    g = Recording()
    with transaction(ACTOR | {"tenant": "qa-" + str(uuid4())}) as db:
        assert assist(db, g, "procurement", "personal_assistant")["model"] == "Kimi-K3.1-Pro"
        with pytest.raises(Rejected):
            assist(db, g, "procurement without an LLM", "personal_assistant")
        job = builder.propose(db, g, "web", live=True)
        for step in ("CONFIRM", "PROPOSE", "TEST", "APPROVE"):
            job = builder.decide(db, job["id"], job["version"], step, gateway=g)
        builder.deploy(db, job["id"], job["version"])
        def run():
            return runtime.run(db, job["desk_id"], "testing-live", live=True, gateway=g)
        first = run()
        assert first["model"]["model"] == "qwen/qwen3.7-plus"
        assert run()["id"] == first["id"]
        assert g.roles == ["intent", "personal_assistant", "product_business", "architecture",
                           "engineering", "quality_risk", "runtime"]
