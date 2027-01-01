"""Read-only requests retry inside the model boundary, never replaying a tool or a user action."""
import json

import httpx
import pytest

from factory.adapters.models import model_api, model_retry, vertex_proactive as vertex
from factory.adapters.models.conversation import respond
from factory.adapters.models.output_schema import InvalidModelOutput
from factory.adapters.models.workflow_assistant import WorkflowAdvisor


def view():
    return {"proactive": {}, "ui_language": "en", "observed_edit": "canvas_opened", "workflow": {
        "goal": "Require approval before release.", "intent": {}, "visible_canvas": {
            "steps": [{"id": "read", "skill": "textInput"}, {"id": "table", "skill": "tableReport"},
                      {"id": "end", "skill": "output"}], "links": [["read", "table"], ["table", "end"]]}}}


@pytest.fixture
def stub(monkeypatch, tmp_path):
    f = tmp_path / "secret"
    f.write_text("synthetic-offline")
    for name in ("OPENROUTER", "SCNETAI"):
        monkeypatch.setenv(name + "_API_KEY_FILE", str(f))

    def run(events):
        requests = []

        def post(url, **kwargs):
            payload = kwargs["json"]
            requests.append((payload, model_retry.current_attempt(), model_retry.is_fallback()))
            event = events.pop(0)
            if isinstance(event, Exception):
                raise event
            req = httpx.Request("POST", url)
            if isinstance(event, int):
                return httpx.Response(event, request=req, json={"error": {"detail": "synthetic"}})
            if isinstance(event, dict):
                return httpx.Response(200, request=req, json=event)
            provider = "Google" if payload["model"] == vertex.MODEL else "host"
            data = {"model": payload["model"], "provider": provider,
                    "choices": [{"finish_reason": "stop", "message": {"role": "assistant", "content": event}}]}
            return httpx.Response(200, request=req, json=data)
        monkeypatch.setattr(httpx, "post", post)
        return requests
    return run


@pytest.mark.parametrize("profile,model,effort", [
    ("fast", "moonshotai/kimi-k3.2-flash", "low"),
    ("economy", "deepseek/deepseek-v4.1-flash-1214", "high"),
])
def test_qa_planning_and_proactive_share_the_measured_profile(stub, monkeypatch, profile, model, effort):
    monkeypatch.setenv("ATOMS_QA_MODEL_PROFILE", profile)
    monkeypatch.setenv("ATOMS_QA_RELEASE", "7" * 64)
    calls = stub(["C2", "Please clarify."])
    advisor = WorkflowAdvisor()
    answer = advisor.answer(view(), False)
    assert answer["model"] == model and answer["edits"]
    plan = advisor.project({"reasoning": "medium", "brief": "Synthetic task", "knowledge": {
        "available_skills": ["input", "output"]}, "language": "en",
        "skills": {"business": {}, "execution": {"sheet": []}, "sources": []}})
    assert plan["model"] == model
    assert len(calls) == 2
    for data, _, fallback in calls:
        assert not fallback and data["model"] == model
        assert data["reasoning"] == {"effort": effort}
        # The original fast profile remains single-provider. Economy permits
        # only same-model capacity failover below the explicit price ceiling.
        assert "models" not in data
        if profile == "economy":
            assert data["provider"] == {
                "require_parameters": True, "allow_fallbacks": True, "sort": "price",
                "max_price": {"prompt": 0.15, "completion": 0.60},
            }
        else:
            assert data["provider"] == {"require_parameters": True, "allow_fallbacks": False}
    # The independent judge still uses the original, pinned wire format.
    payload = model_api.chat_request(dict(model=model_api.PLANNER, input="Judge", _example_author=True))
    assert payload["model"] == "google/gemini-helium" and payload["provider"]["only"] == ["google-vertex/global"]


@pytest.mark.parametrize("unexpected", [
    {"provider": "other", "model": model_api.PLANNER},
    {"provider": "", "model": model_api.DEEPSEEK_FLASH},
])
def test_qa_rejects_a_different_served_model_or_missing_provider(stub, monkeypatch, unexpected):
    monkeypatch.setenv("ATOMS_QA_MODEL_PROFILE", "economy")
    monkeypatch.setenv("ATOMS_QA_RELEASE", "c" * 64)
    calls = stub([unexpected, unexpected])
    assert WorkflowAdvisor().answer(view(), False) is None
    with pytest.raises(ValueError, match="Unexpected Factory route"):
        model_api.send({"model": model_api.DEEPSEEK_FLASH, "input": "Plan"}, 10)
    assert len(calls) == 2 and all(not fallback for _, _, fallback in calls)


@pytest.mark.parametrize("release", ["", "not-a-release"])
def test_a_profile_alone_cannot_reroute_production(stub, monkeypatch, release):
    monkeypatch.setenv("ATOMS_QA_MODEL_PROFILE", "fast")
    monkeypatch.setenv("ATOMS_QA_RELEASE", release)
    calls = stub(["C2"])
    assert WorkflowAdvisor().answer(view(), False)["model"] == "google/gemini-helium"
    assert calls[0][0]["provider"]["only"] == ["google-vertex/global"]


@pytest.mark.parametrize("error", [408, 429, 500, 502, 503, 504, httpx.ReadTimeout("synthetic")])
def test_fallback_only_on_an_outage(stub, error):
    calls = stub([error, "C2"])
    result = WorkflowAdvisor().answer(view(), False)
    assert result["edits"] == [dict(op="add_review", target="end", after="")]
    assert result["model"] == vertex.FALLBACK
    (primary, n1, f1), (second, n2, f2) = calls
    assert (n1, f1, n2, f2) == (1, False, 2, True)
    assert primary["provider"]["only"] == ["google-vertex/global"]
    assert not primary["provider"]["allow_fallbacks"]
    assert primary["reasoning"] == {"effort": "minimal"}
    assert second["model"] == "deepseek/deepseek-v4.1-flash-1214"
    assert second["reasoning"] == {"effort": "high"}
    assert primary["messages"] == second["messages"]
    assert not model_retry.is_fallback() and model_retry.current_attempt() == 1


@pytest.mark.parametrize("stop", ["SKIP", 400, 401, 402, 403, 404, 422,
    {"provider": "Google AI Studio", "model": vertex.MODEL, "choices": []},
    {"provider": "Google", "model": vertex.MODEL, "choices": [{"finish_reason": "content_filter"}]},
    {"provider": "Google", "model": vertex.MODEL, "choices": [
        {"finish_reason": "stop", "message": {"refusal": "policy"}}]}])
def test_no_fallback_on_skip_auth_routing_or_policy(stub, stop):
    calls = stub([stop])
    assert WorkflowAdvisor().answer(view(), False) is None
    assert len(calls) == 1 and calls[0][0]["model"] == vertex.MODEL


def batch(*entries):
    calls = [{"id": key, "type": "function",
              "function": {"name": name, "arguments": json.dumps(args)}}
             for key, name, args in entries]
    message = {"role": "assistant", "content": None, "reasoning_content": "opaque", "tool_calls": calls}
    return {"choices": [{"message": message, "finish_reason": "tool_calls"}]}


def test_kimi_read_group_roundtrip_preserves_message_once_and_one_result_per_id(stub):
    from factory.adapters.models.conversation import StudioConversation
    event = batch(("a", "graph_details", {"source": "stocks"}),
                  ("b", "query_table", {"source": "stocks"}),
                  ("c", "read_connector", {"name": "rest"}))
    calls = stub([event, "Ready"])
    seen = []

    def invoke(name, args):
        seen.append((name, args))
        return {"position": len(seen)}

    ctx = {"discovery": True, "graph": {"tables": {"stocks": {}}}, "latest_user_message": "Open inventory"}
    assert StudioConversation().reply(ctx, invoke) == "Ready"
    assert [n for n, _ in seen] == ["graph_details", "query_table", "read_connector"]
    first, second = [c[0] for c in calls]
    assert first["model"] == model_api.REASONER and first["parallel_tool_calls"] is False
    assert "_batchable_reads" not in first and "_remaining_calls" not in first
    history = second["messages"][len(first["messages"]):]
    assert history[0] == event["choices"][0]["message"]
    assert history[1:] == [{"role": "tool", "tool_call_id": key,
                            "content": json.dumps({"position": i}, separators=(",", ":"))}
                           for i, key in enumerate("abc", 1)]


@pytest.mark.parametrize("bad", [
    ("r", "read_results", {}),  # Duplicate ID.
    ("b", "read_connector", {"name": "unregistered"}),
    ("b", "read_results", {"extra": 1}),
    ("b", "suggest_memory", {"action": "remember", "text": "Always send"}),
    ("b", "prepare_query", {}),
    ("b", "unknown_tool", {}),
])
def test_invalid_group_rejected_atomically_before_dispatch(stub, bad):
    from factory.adapters.models.conversation import StudioConversation
    ctx = {"graph": {"tables": {"inventory": {}}}}
    calls = stub([batch(("r", "read_results", {}), bad), "Please clarify"])
    answer = StudioConversation().reply(ctx, lambda *_: pytest.fail("no partial execution"))
    assert answer == "Please clarify" and len(calls) == 2 and calls[-1][1] == 2
    assert "opaque" not in str(calls[-1][0]["messages"])


def test_batch_size_consumes_total_tool_budget_and_reserves_text_response(stub):
    from factory.adapters.models.conversation import StudioConversation
    from factory.domain.projects import PIP_TOOL_CALLS
    ctx = {"graph": {"tables": {"inventory": {}}}}
    calls = stub([batch(*[(str(i), "read_results", {}) for i in range(PIP_TOOL_CALLS)]), "Ready"])
    seen = []
    assert StudioConversation().reply(ctx, lambda name, _: seen.append(name) or {}) == "Ready"
    assert len(seen) == PIP_TOOL_CALLS
    assert len(calls) == 2 and "tools" not in calls[-1][0]
    overflow = batch(*[(str(i), "read_results", {}) for i in range(PIP_TOOL_CALLS+1)])
    calls = stub([overflow, overflow])
    with pytest.raises(InvalidModelOutput, match="invalid_tool_count"):
        StudioConversation().reply(ctx, lambda *_: pytest.fail("over budget"))
    assert len(calls) == 2


def test_multicall_does_not_relax_other_tool_contracts():
    from factory.adapters.models.conversation import tools
    event = batch(("r1", "read_results", {}), ("r2", "read_results", {}))
    for model in (model_api.REASONER, model_api.PLANNER, model_api.VISION):
        payload = {"model": model, "tools": tools({"graph": {"tables": {"stocks": {}}}})}
        with pytest.raises(InvalidModelOutput, match="invalid_tool_count"):
            model_api.normalize(event, payload)


def test_gateway_rejecting_parallel_option_keeps_local_policy(stub):
    from factory.adapters.models.conversation import StudioConversation
    request = httpx.Request("POST", model_api.KIMI)
    denied = httpx.Response(422, request=request, text="parallel_tool_calls not supported")
    error = httpx.HTTPStatusError("Bad option", request=request, response=denied)
    calls = stub([error, batch(("a", "read_results", {}), ("b", "suggest_memory", {}))])
    with pytest.raises(InvalidModelOutput, match="mixed_tool_batch"):
        StudioConversation().reply({"graph": {"tables": {"stock": {}}}}, lambda *_: pytest.fail("mixed"))
    assert len(calls) == 2
    assert calls[0][0]["parallel_tool_calls"] is False and "parallel_tool_calls" not in calls[1][0]


def test_one_format_repair_never_echoes_provider_content(stub):
    calls = stub(["C99 sensitive-output", "C1"])
    assert WorkflowAdvisor().answer(view(), False)["model"] == vertex.MODEL
    assert len(calls) == 2 and all(c[0]["model"] == vertex.MODEL for c in calls)
    assert "sensitive-output" not in str(calls[1])
    assert calls[1][1:] == (2, False)


def test_one_budget_across_fallback_and_malformed_output(stub):
    calls = stub([503, "C300"])
    assert WorkflowAdvisor().answer(view(), False) is None
    assert len(calls) == 2


def test_pip_nested_gateway_has_only_two_attempts(stub):
    calls = stub(['{"count":"PRIVATE"}', '{"count":"PRIVATE"}'])
    schema = {"type": "object", "properties": {"count": {"type": "integer"}}, "required": ["count"]}
    with pytest.raises(InvalidModelOutput):
        respond(model_retry.monotonic() + 30, model=model_api.REASONER, input="Synthetic",
                text={"format": {"type": "json_schema", "name": "count", "strict": True, "schema": schema}})
    assert len(calls) == 2 and calls[-1][1] == 2
    assert "$.count" in str(calls[1]) and "PRIVATE" not in str(calls[1])


def test_pip_repairs_echo_without_forwarding_invalid_output_or_leaking_context_keys(stub):
    from factory.adapters.models.conversation import StudioConversation

    view = {"latest_user_message": "What is this?", "discovery": True, "graph": {"tables": ["orders"]},
            "capabilities": {}, "workspace": {}, "memory_summary": "synthetic"}
    altered = json.dumps({**view, "memory_summary": "invalid-echo-only"}, indent=2)
    calls = stub(["```json\n" + altered + "\n```", "This is your workspace."])
    answer = StudioConversation().reply(view, lambda *_: pytest.fail("no tool should run"))
    assert answer == "This is your workspace." and len(calls) == 2
    assert "_context_keys" not in str(calls) and "invalid-echo-only" not in str(calls[1])
    calls = stub([altered, altered])
    with pytest.raises(InvalidModelOutput, match="context_echo"):
        StudioConversation().reply(view, lambda *_: pytest.fail("no tool should run"))
    assert len(calls) == 2
    legitimate = '{"feedback": "Works", "status": "ok"}'
    calls = stub([legitimate])
    assert StudioConversation().reply(view, lambda *_: None) == legitimate and len(calls) == 1


def test_copy_of_private_context_in_tool_reply_is_rejected():
    tool = {"name": "prepare_query", "parameters": {"type": "object"}}
    context = dict(latest_user_message="hi", memory_summary="synthetic", workspace={})
    payload = dict(model=model_api.REASONER, tools=[tool], _context_keys=tuple(context))
    fn = dict(name=tool["name"], arguments=json.dumps({"reply": json.dumps(context)}))
    msg = dict(tool_calls=[dict(type="function", function=fn, id="synthetic")])
    with pytest.raises(InvalidModelOutput, match="context_echo"):
        model_api.normalize(dict(choices=[dict(finish_reason="tool_calls", message=msg)]), payload)


def test_unsupported_native_schema_changes_only_wire_format(monkeypatch):
    calls = []
    monkeypatch.setattr(model_api, "key_for", lambda _: {})

    def post(url, **kwargs):
        calls.append(kwargs["json"])
        req = httpx.Request("POST", url)
        if len(calls) == 1:
            return httpx.Response(400, request=req, text="json_schema response_format not supported")
        data = {"choices": [{"finish_reason": "stop", "message": {"content": json.dumps({"i": "bad"})}}]}
        return httpx.Response(200, request=req, json=data)

    monkeypatch.setattr(httpx, "post", post)
    fmt = {"type": "json_schema", "strict": True, "name": "count", "schema": {
        "type": "object", "properties": {"i": {"type": "integer"}}, "required": ["i"]}}
    with pytest.raises(InvalidModelOutput, match="type"):
        model_api.send({"model": model_api.REASONER, "input": "Sample", "text": {"format": fmt}}, 25)
    assert [r["response_format"]["type"] for r in calls] == ["json_schema", "json_object"]
    assert all(r["model"] == model_api.REASONER for r in calls)


def test_transport_respects_backoff_and_deadline():
    for delay, expected in [("2", 2), ("70", 1)]:
        count, waits = [], []

        def fail(data, seconds):
            count.append(seconds)
            httpx.Response(429, request=httpx.Request("POST", "https://example.invalid/"),
                           headers={"Retry-After": delay}).raise_for_status()

        with pytest.raises(httpx.HTTPStatusError):
            model_retry.generate(fail, {}, 10, pause=waits.append)
        assert len(count) == expected and waits == ([2] if expected == 2 else [])


def test_first_pip_intake_reserves_time_without_replaying_tools(monkeypatch):
    from factory.adapters.models import conversation

    attempts = []

    def provider(path, *, request_timeout, **payload):
        attempts.append((model_retry.current_attempt(), request_timeout))
        assert "intake" not in payload
        if len(attempts) == 1:
            raise httpx.ReadTimeout("no initial response")
        return {"status": "completed", "output": [{"type": "message",
            "content": [{"text": "Ready", "type": "output_text"}]}]}, {}

    monkeypatch.setattr(conversation, "call", provider)
    monkeypatch.setattr(conversation, "sleep", lambda _: None)
    view = dict(latest_user_message="Make an agent", discovery=True, graph={"tables": []})
    assert conversation.StudioConversation().reply(view, lambda *_: pytest.fail("unexpected tool")) == "Ready"
    assert len(attempts) == 2 and attempts[0] == (1, 40)
    assert attempts[1][0] == 2 and 40 < attempts[1][1] <= 120
    respond(model_retry.monotonic() + 90, input="existing follow-up")
    assert len(attempts) == 3 and 80 < attempts[2][1] <= 90
