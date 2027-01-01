"""Network-free tests for the Pip dialogue routes. No model controls the route."""
import json
from time import monotonic

import httpx
import pytest

from factory.adapters.models import conversation, model_api as api
from factory.adapters.models.output_schema import InvalidModelOutput
from factory.adapters.trace_content import sanitized

TOOL = {"type": "function", "name": "lookup", "description": "Read a sample",
        "parameters": {"type": "object", "additionalProperties": False,
                       "properties": {"code": {"type": "string"}}, "required": ["code"]}}


@pytest.fixture
def wire(tmp_path, monkeypatch):
    for name in ("OPENAI", "OPENROUTER", "SCNETAI"):
        token = tmp_path / name
        token.write_text("offline-" + name)
        monkeypatch.setenv(name + "_API_KEY_FILE", str(token))
    monkeypatch.setenv("ATOMS_PIP_ROUTE", "sol-low")
    monkeypatch.setenv("ATOMS_QA_RELEASE", "a"*64)
    monkeypatch.setenv("ATOMS_LANGFUSE_ENVIRONMENT", "test-8104")
    calls, answers = [], []

    def post(url, **kw):
        calls.append((url, kw["headers"]["Authorization"] == "Bearer offline-OPENAI", kw["json"]))
        assert not kw["trust_env"]
        return httpx.Response(200, json=answers.pop(0), request=httpx.Request("POST", url))

    monkeypatch.setattr(httpx, "post", post)
    return calls, answers


def run(messages):
    return conversation.respond(monotonic()+15, model=api.pip_model(), _pip_chat=True, input=messages,
                                instructions="Read a sample", tools=[TOOL], tool_choice="auto",
                                max_output_tokens=12000, _context_keys=("available",))


def sol(*items):
    return {"model": api.SOL, "status": "completed", "id": "r1", "output": list(items),
            "usage": {"input_tokens": 14, "output_tokens": 16, "total_tokens": 30}}


def lookup():
    return {"type": "function_call", "status": "completed", "name": "lookup", "call_id": "c1",
            "arguments": '{"code":"abc"}'}


def test_sol_is_stateless_and_uses_only_validated_tool_outputs(wire):
    calls, replies = wire
    replies.extend([sol({"type": "reasoning", "id": "rs_a", "encrypted_content": "opaque", "summary": []}, lookup()),
                    sol({"type": "message", "content": [{"type": "output_text", "text": "Done"}]})])
    messages = [{"role": "user", "content": "Check the code"}]
    data, info = run(messages)
    assert info["model"] == api.SOL and info["tokens"] == 30
    assert data["output"][-1]["arguments"] == lookup()["arguments"]
    next_messages = messages + data["output"] + [dict(type="function_call_output", call_id="c1", output="ok")]
    assert run(next_messages)[0]["output"][0]["content"][0]["text"] == "Done"
    assert "opaque" in json.dumps(calls[1][2]["input"]) and "opaque" not in json.dumps(sanitized(next_messages))
    for url, direct, body in calls:
        assert direct and url == "https://api.openai.com/v1/responses"
        assert body["store"] is False and body["reasoning"] == {"effort": "low"}
        assert "provider" not in body and "_pip_chat" not in body
        assert body["tools"][0]["name"] == "lookup"


def test_sol_preserves_schema_and_no_execution_on_invalid_batches(wire):
    calls, replies = wire
    replies.extend([sol(lookup() | {"arguments": '{"code":1}'}), sol(lookup(), lookup())])
    with pytest.raises(InvalidModelOutput):
        run([{"role": "user", "content": "Check"}])
    assert len(calls) == 2 and "Invalid output" in calls[1][2]["instructions"]


def test_qa_never_uses_wrong_model_or_provider_on_refusal(wire):
    calls, replies = wire
    replies.append(sol({"type": "message", "content": [{"type": "refusal"}]}))
    with pytest.raises(ValueError):
        run([{"role": "user", "content": "Check"}])
    assert len(calls) == 1


def test_production_keeps_existing_route_until_explicit_flash_opt_in(wire, monkeypatch):
    calls, replies = wire
    monkeypatch.setenv("ATOMS_LANGFUSE_ENVIRONMENT", "production")
    assert api.pip_model() == api.REASONER
    monkeypatch.setenv("ATOMS_PIP_ROUTE", "kimi-flash-low")
    assert api.pip_model() == api.KIMI_FLASH
    replies.append({"model": api.KIMI_FLASH, "provider": "host", "choices": [
        {"finish_reason": "stop", "message": {"role": "assistant", "content": "Ready"}}]})
    run([{"role": "user", "content": "Check"}])
    url, direct, body = calls[0]
    assert url == api.ROUTER + "/chat/completions" and not direct
    assert body["reasoning"] == {"effort": "low"} and body["model"] == api.KIMI_FLASH
    assert "reasoning_effort" not in body



def test_studio_summary_tracks_recorder_route_without_a_second_openai_key(wire, monkeypatch):
    from factory.entrypoints.shared import model_profiles
    monkeypatch.delenv("OPENAI_API_KEY_FILE")
    assert model_profiles(None)["assistant"] == api.SOL
    monkeypatch.setenv("ATOMS_PIP_ROUTE", "kimi-flash-low")
    assert model_profiles(None)["assistant"] == api.KIMI_FLASH


def test_read_only_assessment_uses_chat_route_with_separate_structured_audit(wire):
    from factory.adapters.models.requirements import StudioAssessor
    calls, replies = wire
    result = dict(intent="dialogue", saved_slot=0, lookup="", interaction="none", continuous=False)
    replies.append(sol(lookup() | dict(name="check_offer", arguments=json.dumps(result))))
    assert StudioAssessor().audit({"phase": "question", "answer": "Which time?"}) == result
    assert len(calls) == 1
    _, direct, wire_data = calls[0]
    assert direct and wire_data["model"] == api.SOL and not wire_data["store"]
    assert wire_data["tool_choice"] == "required" and wire_data["tools"][0]["name"] == "check_offer"
    assert json.loads(wire_data["input"][0]["content"])["phase"] == "question"
