"""Run in the isolated cloud suite. No gateways or accounts are needed."""

from copy import deepcopy
from dataclasses import replace
import json
import socket

import httpx
import pytest

from factory.domain.errors import Rejected
from factory.sovereign import compiler, decision, examples, execution


@pytest.mark.parametrize(("query", "kind"), [
    ("Mỗi sáng tìm tin mới về robot bệnh viện trên các trang tôi chọn", "web"),
    ("Theo dõi hợp đồng và nhà cung cấp để trình ký", "tracker"),
    ("Chỉ nhắc sau 5 ngày làm việc và không nhắc lại trong 3 ngày làm việc", "nudger"),
    ("Check trade finance documents", "documents"),
    ("", "REVIEW"), ("any task", "REVIEW"), ("web OCR", "REVIEW"),
])
def test_local_intent_has_auditable_routing(query, kind):
    result = decision.classify(query)
    assert result["decision"] == kind
    assert set(result) == {"decision", "reason_code", "evidence_refs", "model_version"}


def test_gate_is_fail_closed():
    assert decision.gate("policy", True, ["p"])["decision"] == "ALLOW"
    assert decision.gate("policy", False, ["p"])["decision"] == "BLOCK"
    assert decision.gate("policy", None, ["p"])["decision"] == "REVIEW"
    assert decision.gate("policy", True, [])["decision"] == "REVIEW"
    assert decision.gate("policy", "yes", ["p"])["decision"] == "REVIEW"
    for invalid in (None, "unstructured", {"not": "a list"}, [" ", 42]):
        assert decision.gate("policy", True, invalid)["decision"] == "REVIEW"


@pytest.mark.parametrize("model", [decision.ARTICLE, decision.DOCUMENT, decision.SUPPLIER, decision.NUDGE])
def test_all_model_rules_are_ordered_and_unsupported_decisions_review(model):
    for i, (key, answer, reason) in enumerate(model.table):
        inputs = {k: True for k, _, _ in model.table[i:]}
        result = model.evaluate(inputs, ["source", "source"])
        assert result["decision"] == answer and result["reason_code"] == reason
        assert result["evidence_refs"] == ["source"]
        assert model.evaluate({key: True}, [])["decision"] == "REVIEW"
    assert model.evaluate({}, ["source"])["decision"] == "REVIEW"


@pytest.mark.parametrize("text", [
    "without an LLM", "No LLM", "no LLMs", "không dùng LLM", "không sử dụng LLM", "LLM-free",
    "without using any large language model", "không sử dụng mô hình ngôn ngữ lớn",
])
def test_explicit_generation_opt_out(text):
    assert examples.no_llm(text)
    assert not examples.no_llm("Draft a summary")


def test_user_changes_are_structured_not_executable():
    query = "Chỉ lấy website trường đại học và bỏ Telegram"
    assert examples.query_config(query, "web") == {
        "university_only": True, "gmail": True, "telegram": False,
    }
    query = "Chỉ nhắc sau 7 ngày làm việc và không nhắc lại trong 4 ngày làm việc"
    assert examples.query_config(query, "nudger") == {"wait_days": 7, "repeat_days": 4}


def test_every_fixture_runs_without_egress_or_large_model(monkeypatch):
    def forbidden(*args, **kwargs):
        pytest.fail("An external call escaped the deterministic execution boundary")

    monkeypatch.setattr(httpx.Client, "send", forbidden)
    monkeypatch.setattr(httpx.AsyncClient, "send", forbidden)
    monkeypatch.setattr(httpx, "post", forbidden)
    monkeypatch.setattr(socket.socket, "connect", forbidden)
    monkeypatch.setattr(socket, "create_connection", forbidden)
    for kind in compiler.DEFAULTS:
        assert decision.classify(kind if kind != "documents" else "chứng từ")["decision"] == kind
        compiled = compiler.compile_workflow(compiler.workflow(kind), without_llm=True, offline=True)
        assert not any(lock["uses_llm"] or lock["remote"] for lock in compiled["skill_lock"])
        report = execution.sandbox(compiled)
        assert report["passed"] and report["sent"] == 0, report["cases"]
        assert json.loads(json.dumps(report)) == report


@pytest.mark.parametrize("skill", ["summarize@1", "smart.digest@1", "backup.digest@1"])
def test_no_llm_applies_to_direct_nested_and_fallback_skills(skill):
    spec = compiler.workflow("web")
    next(n for n in spec["nodes"] if n["id"] == "digest")["skill"] = skill
    permitted = compiler.compile_workflow(spec)
    assert any(lock["skill"] == "summarize@1" and lock["uses_llm"] for lock in permitted["skill_lock"])
    with pytest.raises(Rejected, match="LLM_FORBIDDEN"):
        compiler.compile_workflow(spec, without_llm=True)
    with pytest.raises(Rejected, match="REVOKED"):
        compiler.compile_workflow(spec, revoked=["vnpt.summarize@1"])


def test_downstream_is_recompiled_and_pinned(monkeypatch):
    tracker, nudger = compiler.workflow("tracker"), compiler.workflow("nudger")
    child = compiler.compile_workflow(nudger)
    root = compiler.compile_workflow(tracker, downstream=[child])
    assert root["downstream"] == [child["digest"]]
    release = child | {"id": "nudger@5", "version": 5, "tested": True}
    assert compiler.compile_workflow(tracker, downstream=[release]) == root
    with pytest.raises(Rejected, match="REVOKED"):
        compiler.compile_workflow(tracker, downstream=[child], revoked=["calendar.read@1"])
    corrupted = deepcopy(child)
    corrupted["skill_lock"] = []
    with pytest.raises(Rejected, match="DOWNSTREAM_LOCK_CHANGED"):
        compiler.compile_workflow(tracker, downstream=[corrupted])
    modified = replace(compiler.CATALOG["nudge@1"], fallback=("summarize@1",))
    monkeypatch.setitem(compiler.CATALOG, "nudge@1", modified)
    child = compiler.compile_workflow(nudger)
    with pytest.raises(Rejected, match="LLM_FORBIDDEN"):
        compiler.compile_workflow(tracker, downstream=[child], without_llm=True)


def test_incompatible_remote_and_recursive_skills_cannot_compile(monkeypatch):
    web = compiler.workflow("web")
    item = compiler.CATALOG["digest@1"]
    monkeypatch.setitem(compiler.CATALOG, "digest@1", replace(item, remote=True))
    with pytest.raises(Rejected, match="OFFLINE_ONLY"):
        compiler.compile_workflow(web, offline=True)
    monkeypatch.setitem(compiler.CATALOG, "digest@1", replace(item, children=("digest@1",)))
    with pytest.raises(Rejected, match="DEPENDENCY_CYCLE"):
        compiler.compile_workflow(web)


@pytest.mark.parametrize("kind", list(compiler.DEFAULTS))
def test_compilation_is_idempotent_and_complete(kind):
    raw = compiler.workflow(kind)
    before = deepcopy(raw)
    artifact = compiler.compile_workflow(raw)
    assert raw == before and artifact == compiler.compile_workflow(artifact["workflow"])
    assert artifact["order"][-1] == "output"
    for lock in artifact["skill_lock"]:
        assert all(lock[k] for k in ("tool", "input_schema", "output_schema", "provider", "model", "mode"))
    assert json.loads(json.dumps(artifact)) == artifact


def test_protected_drafts_cannot_bypass_review_or_share_a_ticket():
    graph = compiler.compile_workflow(compiler.workflow("web"))["workflow"]
    for start in ("gmail", "telegram", "gmail_approval", "telegram_recheck"):
        bypass = deepcopy(graph)
        bypass["edges"].append(compiler.edge(start, "output"))
        with pytest.raises(Rejected):
            compiler.compile_workflow(bypass)
    forged = deepcopy(graph)
    next(e for e in forged["edges"] if e["target"] == "gmail_approval")["source"] = "telegram"
    with pytest.raises(Rejected):
        compiler.compile_workflow(forged)


def test_invalid_workflow_shapes_are_rejected():
    spec = compiler.workflow("tracker")
    spec["nodes"][0]["skill"] = "untrusted.script@1"
    with pytest.raises(Rejected, match="UNREGISTERED_SKILL"):
        compiler.compile_workflow(spec)
    spec = compiler.workflow("documents")
    spec["edges"][1]["port"] = "complete"
    with pytest.raises(Rejected, match="INVALID_CONDITION"):
        compiler.compile_workflow(spec)
    spec = compiler.workflow("documents")
    spec["edges"].append(compiler.edge("request", "ocr"))
    with pytest.raises(Rejected, match="CYCLE"):
        compiler.compile_workflow(spec)
    spec = compiler.workflow("web")
    spec["edges"][0]["target"] = "compare"
    with pytest.raises(Rejected):
        compiler.compile_workflow(spec)
    spec = compiler.workflow("nudger", {"wait_days": True})
    with pytest.raises(Rejected, match="INVALID_PARAMETER"):
        compiler.compile_workflow(spec)


def test_only_affected_dependencies_are_revoked():
    with pytest.raises(Rejected, match="REVOKED"):
        compiler.compile_workflow(compiler.workflow("tracker"), revoked=["risk.read@2"])
    for kind in ("web", "documents", "nudger"):
        plan = compiler.compile_workflow(compiler.workflow(kind), revoked=["risk.read@2"])
        assert "risk.read@2" not in plan["required_permissions"]
