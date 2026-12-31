from copy import deepcopy

import pytest

from factory.domain.errors import Rejected
pytest.importorskip("boto3")
from factory.sovereign import catalog, compiler  # noqa: E402


class MemoryStore:
    def __init__(self, *grants):
        self.grants = grants
        self.writes = []

    def can(self, name):
        return name in self.grants

    def put(self, kind, item):
        self.writes.append((kind, item))
        return item


def test_metadata_does_not_enable_private_services_or_replace_compiler():
    entries = catalog.catalog()
    assert len(entries) == len(compiler.CATALOG) + 13
    assert len({entry["skill"] for entry in entries}) == len(entries)
    provider = {r["adapter"]: r for r in entries if r["provider"] == "AI tools"}
    assert len(provider) == 13 and all(r["remote_quota"] == 0 for r in provider.values())
    assert all(r["mode"] != "LIVE" and not r["can_derive"] for r in provider.values())
    assert provider["smartbotIntent"]["consent_required"]
    rag = provider["smartbotRag"]
    assert rag["skill"] == "ai.smartbotRag@1" and rag["tool"] == "messaging.rag@1"
    assert rag["inputs"] == ["question", "scoped.documents"] and rag["output"] == "cited.answer"
    assert rag["uses_llm"] and rag["mode"] == "FIXTURE" and rag["private_adapter"] is None
    assert rag["skill"] not in compiler.CATALOG
    assert all(provider[k]["draft_only"] for k in ("smartbotReply", "smartbotNotify"))
    next(r for r in entries if r["skill"] == "eligibility@2")["config"]["wait_days"] = -1
    assert compiler.FIELDS["eligibility@2"]["wait_days"] == 5


def test_preset_is_validated_without_activating_a_tool():
    db = MemoryStore("build", "calendar.read@1", "mail.read@1", "directory.read@1")
    config = {"wait_days": 8, "repeat_days": 4}
    before = deepcopy(compiler.FIELDS)
    item = catalog.derive(db, "eligibility@2", "Nhắc việc sau 8 ngày", config)
    config.clear()
    assert item["config"]["wait_days"] == 8 and item["version"] == 1
    assert db.writes == [("skill", item)] and compiler.FIELDS == before


@pytest.mark.parametrize(("skill", "config"), [
    ("unknown@1", {}), ("approval@1", {}), ("smartbotReply@1", {}), ("discover@1", {}),
    ("check@1", {"compare": "yes"}), ("gmail.draft@1", {"enabled": True, "url": "http://outside.invalid"}),
    ("eligibility@2", {"wait_days": 0, "repeat_days": 2}),
])
def test_invalid_configuration_and_control_nodes_cannot_be_derived(skill, config):
    db = MemoryStore("build")
    with pytest.raises(Rejected):
        catalog.derive(db, skill, "My preset", config)
    assert not db.writes


def test_derive_requires_permissions_and_safe_title():
    db = MemoryStore("build")
    with pytest.raises(Rejected, match="PERMISSION_REQUIRED"):
        catalog.derive(db, "discover@1", "Custom feeds", {"university_only": True})
    with pytest.raises(Rejected, match="INVALID_TITLE"):
        catalog.derive(db, "check@1", "<script>", {"compare": True})
    assert not db.writes


def test_enterprise_routes_do_not_modify_public_studio():
    from fastapi.testclient import TestClient
    from factory.entrypoints import atomix, sovereign

    assert atomix.app is not sovereign.app
    path = "/api/v1/studio/models"
    assert TestClient(sovereign.app).get(path).status_code == 403
    assert TestClient(atomix.app).get(path).status_code == 404
