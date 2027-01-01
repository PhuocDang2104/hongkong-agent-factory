"""A QA verifier must never silently consume the production model budget."""
import json
from time import monotonic

import httpx
import pytest

from factory.adapters.models import model_api
from factory.adapters.models.examples import ExampleAuthor
from factory.application.ports.planning_errors import Unavailable

SOL = "gpt-6.2-sol"


@pytest.fixture
def qa(monkeypatch, tmp_path):
    token = tmp_path / "qa-key"
    token.write_text("offline-test-only")
    for key, value in {"ATOMS_QA_VERIFIER": "sol", "ATOMS_QA_MODEL_PROFILE": "economy",
                       "ATOMS_QA_RELEASE": "1" * 64, "ATOMS_LANGFUSE_ENVIRONMENT": "test-8104",
                       "OPENAI_API_KEY_FILE": str(token)}.items():
        monkeypatch.setenv(key, value)
    calls, replies = [], []

    def post(url, **kw):
        calls.append((url, kw["json"]))
        assert kw["headers"]["Authorization"] == "Bearer offline-test-only"
        data = replies.pop(0)
        return httpx.Response(data if isinstance(data, int) else 200, json=data, request=httpx.Request("POST", url))

    monkeypatch.setattr(httpx, "post", post)
    return calls, replies


def output(args, *, name="identify_result", model=SOL, status="completed"):
    return {"model": model, "status": status, "id": "resp_1", "output": [
        {"type": "reasoning", "summary": []},
        {"type": "function_call", "name": name, "call_id": "call_1", "status": "completed",
         "arguments": json.dumps(args)}], "usage": {"input_tokens": 50, "output_tokens": 24, "total_tokens": 74}}


def criteria():
    return ExampleAuthor().criteria({"goal": "Read one line", "sources": {}, "evidence": {}}, monotonic() + 16)


def test_live_route_requires_explicit_test_identity(qa, monkeypatch):
    assert model_api.verification_model() == SOL
    assert model_api.planning_model() == model_api.DEEPSEEK_FLASH
    for key, fallback in [("ATOMS_LANGFUSE_ENVIRONMENT", "production"), ("ATOMS_QA_RELEASE", ""),
                          ("ATOMS_QA_VERIFIER", "")]:
        with monkeypatch.context() as env:
            env.setenv(key, fallback)
            assert model_api.verification_model() == model_api.PLANNER
            with pytest.raises(ValueError):
                model_api.key_for(SOL)
    assert not qa[0]


def test_forced_tool_verification_uses_only_direct_openai(qa):
    calls, replies = qa
    replies.extend([output({"bad": "shape"}), output({"source": "lines", "key": "", "unit": "", "outputs": [],
                                                      "scope": "all", "predicate": "", "approvals": 0,
                                                      "missing": "reject", "duplicates": "keep",
                                                      "rules": [], "evidence": ["goal"], "forbidden": []})])
    result = criteria()
    assert result["source"] == "lines" and len(calls) == 2
    for url, body in calls:
        assert url == "https://api.openai.com/v1/responses"
        assert body["model"] == SOL and body["store"] is False
        assert "provider" not in body and "_example_author" not in body
        assert body["tool_choice"] == {"type": "function", "name": "identify_result"}
        assert len(body["tools"]) == 1 and body["parallel_tool_calls"] is False
    assert "Invalid output" in calls[-1][1]["instructions"]


def test_examples_retain_typed_checks(qa):
    calls, replies = qa
    cases = [{"inputs": ["a", "a"], "expected": ["a", "a"], "reviews": []},
             {"inputs": ["z", "b"], "expected": ["z", "b"], "reviews": []}]
    replies.append(output({"cases": cases}, name="check_examples", model=SOL + "-2026-12-01"))
    result = ExampleAuthor()({"goal": "Keep lines", "criteria": {"approvals": 0}, "boundary": {"kind": "lines"}},
                             monotonic() + 20)
    assert result["cases"] == cases
    assert calls[0][1]["tool_choice"]["name"] == "check_examples"


@pytest.mark.parametrize("bad", [401, output({}, model="gpt-6.2-sol-other"),
                                  {"model": SOL, "status": "completed", "output": [
                                      {"type": "message", "content": [{"type": "refusal"}]}]}])
def test_policy_auth_and_route_fail_closed(qa, bad):
    calls, replies = qa
    replies.append(bad)
    with pytest.raises(Unavailable):
        criteria()
    assert len(calls) == 1


def test_wrong_tool_or_missing_key_cannot_fall_back_to_openrouter(qa, monkeypatch):
    calls, replies = qa
    replies.extend([output({}, name="wrong"), output({}, status="incomplete")])
    with pytest.raises(Unavailable):
        criteria()
    assert len(calls) == 2 and all(url.startswith("https://api.openai.com/") for url, _ in calls)
    monkeypatch.delenv("OPENAI_API_KEY_FILE")
    with pytest.raises(Unavailable):
        criteria()
    assert len(calls) == 2


def test_qa_sol_never_passes_through_helium_or_accepts_an_arbitrary_request(qa):
    with pytest.raises(model_api.ModelConfigurationError):
        model_api.send({"model": model_api.PLANNER, "input": "test"}, 10)
    with pytest.raises(ValueError, match="single typed verification"):
        model_api.send({"model": SOL, "input": "test"}, 10)
    assert not qa[0]


def test_qa_provider_error_never_routes_to_a_different_model(qa, monkeypatch):
    calls, replies = qa
    replies.extend([503, 503])
    with pytest.raises(Unavailable):
        criteria()
    assert len(calls) == 2
    assert all(url == "https://api.openai.com/v1/responses" and data["model"] == SOL for url, data in calls)
