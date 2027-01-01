"""Exercise the real span processor offline. No API keys or network needed."""
import json
from concurrent.futures import ThreadPoolExecutor
from contextvars import ContextVar
from uuid import uuid4

import httpx
import pytest
from fastapi import Response

from factory.adapters.langfuse_tracing import LangfuseSink
from factory.adapters.models import model_api
from factory.application import telemetry
from factory.bootstrap import recorder_tracing
from factory.entrypoints.recorder import PipChat, app, traced


@pytest.fixture
def captured(monkeypatch):
    langfuse = pytest.importorskip("langfuse")
    from opentelemetry.sdk.trace import TracerProvider
    from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter

    exporter = InMemorySpanExporter()
    client = langfuse.Langfuse(public_key="pk-lf-" + uuid4().hex, secret_key="sk-lf-offline",
                               base_url="http://127.0.0.1:1", span_exporter=exporter,
                               tracer_provider=TracerProvider(), environment="offline")
    sink = LangfuseSink(client, version="synthetic-release")
    monkeypatch.setattr(app.state, "tracing", sink, raising=False)

    def spans():
        client.flush()
        return exporter.get_finished_spans()
    yield spans
    sink.shutdown()


def test_requires_preview_and_explicit_private_receiver(monkeypatch, tmp_path):
    monkeypatch.delenv("PA_LOOPBACK_PREVIEW", raising=False)
    monkeypatch.delenv("ATOMS_LANGFUSE_ENVIRONMENT", raising=False)
    monkeypatch.setenv("LANGFUSE_PUBLIC_KEY", "ambient")
    config = tmp_path / "settings"
    monkeypatch.setenv("ATOMS_LANGFUSE_CONFIG_FILE", str(config))
    assert recorder_tracing() is None
    monkeypatch.setenv("PA_LOOPBACK_PREVIEW", "1")
    assert recorder_tracing() is None
    for endpoint in ["", "https://cloud.langfuse.com", "http://atoms-lf-bridge:8080@invalid.test"]:
        config.write_text(json.dumps({"base_url": endpoint, "public_key": "pk", "secret_key": "sk",
                                      "release": "test"}))
        assert recorder_tracing() is None


def test_production_opt_in_is_separate_from_preview(monkeypatch, tmp_path):
    langfuse = pytest.importorskip("langfuse")
    clients = []
    monkeypatch.setattr(langfuse, "Langfuse", lambda **options: clients.append(options))
    config = tmp_path / "settings"
    production = "http://atoms-lf-production:8080"
    preview = "http://atoms-lf-bridge:8080"

    def write(url, capture_io=True):
        config.write_text(json.dumps({"base_url": url, "public_key": "pk", "secret_key": "sk",
                                      "capture_io": capture_io, "release": "preview-tree"}))

    monkeypatch.delenv("PA_LOOPBACK_PREVIEW", raising=False)
    monkeypatch.delenv("ATOMS_LANGFUSE_ENVIRONMENT", raising=False)
    monkeypatch.setenv("ATOMS_LANGFUSE_CONFIG_FILE", str(config))
    monkeypatch.setenv("ATOMS_LANGFUSE_RELEASE", "a" * 40)
    monkeypatch.setenv("PA_PUBLIC", "1")
    write(production)
    assert recorder_tracing() is None
    monkeypatch.setenv("ATOMS_LANGFUSE_ENVIRONMENT", "production")
    monkeypatch.setenv("PA_PUBLIC", "0")
    assert recorder_tracing() is None
    monkeypatch.setenv("PA_PUBLIC", "1")
    monkeypatch.setenv("PA_LOOPBACK_PREVIEW", "1")
    assert recorder_tracing() is None
    monkeypatch.delenv("PA_LOOPBACK_PREVIEW")
    monkeypatch.setenv("ATOMS_LANGFUSE_RELEASE", "invalid")
    assert recorder_tracing() is None
    monkeypatch.setenv("ATOMS_LANGFUSE_RELEASE", "b" * 40)
    for url in (preview, "http://127.0.0.1:3105", production + "@invalid.test", "https://cloud.langfuse.com"):
        write(url)
        assert recorder_tracing() is None
    assert not clients
    write(production)
    assert recorder_tracing().capture_io
    assert clients[-1]["base_url"] == production
    assert clients[-1]["environment"] == "production"
    assert clients[-1]["release"] == "b" * 40
    write(production, "true")
    assert not recorder_tracing().capture_io
    monkeypatch.setenv("PA_LOOPBACK_PREVIEW", "1")
    monkeypatch.delenv("ATOMS_LANGFUSE_ENVIRONMENT")
    assert recorder_tracing() is None
    write(preview)
    assert recorder_tracing().capture_io
    assert clients[-1]["environment"] == "test-8104"
    assert clients[-1]["release"] == "preview-tree"
    assert len(clients) == 3


def test_trace_tree_token_counts_and_privacy(captured, monkeypatch):
    session = uuid4()
    message = "SENSITIVE_TEST_MARKER"
    body = PipChat(message=message, locale="vi", view={"page": "assistant", "discovery": True})
    response = Response()
    context = ContextVar("checkpoint", default=None)
    monkeypatch.setattr(model_api, "key_for", lambda _: {"Authorization": message})
    raw = {"choices": [{"finish_reason": "stop", "message": {"content": message}}],
           "usage": {"prompt_tokens": 17, "completion_tokens": 4,
                                                       "total_tokens": 21}}
    monkeypatch.setattr(httpx, "post", lambda *a, **kw: httpx.Response(
        200, json=raw, request=httpx.Request("POST", "https://model.invalid")))

    def nested():
        assert context.get() is None
        with telemetry.observe("factory.plan", prompt=message) as record:
            record.update(reply=message, verdict=message)
            return model_api.send({"model": model_api.REASONER, "input": message}, 3)[0]

    def handle(session, body):
        token = context.set(message)
        try:
            with ThreadPoolExecutor(1) as pool:
                assert pool.submit(telemetry.isolated(nested)).result() == model_api.normalize(raw, {"model": model_api.REASONER})
            assert context.get() == message
            return {"reply": body.message, "discovery": {"stage": "ready"}}
        finally:
            context.reset(token)

    assert traced("pip.chat", handle, session, body, response)["reply"] == message
    assert telemetry.trace_id() is None
    rows = {s.name: s for s in captured()}
    chat, plan, model = (rows[k] for k in ("pip.chat", "factory.plan", "model.generation"))
    assert chat.parent is None and plan.parent == chat.context and model.parent == plan.context
    assert response.headers["X-ATOMS-Trace-Id"] == format(chat.context.trace_id, "032x")
    attrs = model.attributes
    assert attrs["langfuse.observation.model.name"] == model_api.REASONER
    assert json.loads(attrs["langfuse.observation.usage_details"]) == {"input": 17, "output": 4, "total": 21}
    assert chat.attributes["session.id"] == attrs["session.id"] != str(session)
    for span in rows.values():
        assert span.attributes["langfuse.version"] == "synthetic-release"
        assert message not in span.to_json() and str(session) not in span.to_json()


def test_business_error_redacted_and_propagated_once(captured):
    with pytest.raises(ValueError, match="SENSITIVE_TEST_MARKER"):
        with telemetry.root(app.state.tracing, "factory.preview", "session"):
            raise ValueError("SENSITIVE_TEST_MARKER")
    span, = captured()
    assert span.attributes["langfuse.observation.level"] == "ERROR"
    assert "SENSITIVE_TEST_MARKER" not in span.to_json()
    assert telemetry.trace_id() is None


@pytest.mark.parametrize("stage", ["start", "end"])
def test_export_failure_does_not_replay_or_cancel_handler(stage, monkeypatch):
    class Broken:
        trace_id = "a" * 32

        def start(self, *args):
            if stage == "start":
                raise ConnectionError
            return self

        def end(self, **kwargs):
            raise ConnectionError

    monkeypatch.setattr(app.state, "tracing", Broken(), raising=False)
    calls = []

    def handle(session, body):
        calls.append(session)
        return {"reply": "Ready"}

    assert traced("pip.chat", handle, 1, object(), Response()) == {"reply": "Ready"}
    assert calls == [1] and telemetry.trace_id() is None


def test_private_session_scope_and_phase_details(captured):
    session = uuid4().hex
    for request, phase in [(session, "CONFIRM"), (session, "BUILD"), (uuid4().hex, "TESTED")]:
        with telemetry.root(app.state.tracing, "factory.build", request) as record:
            record.update(phase=phase, step_count=6, exception_count=0, content="SENSITIVE_TEST_MARKER")
    first, second, third = captured()
    assert first.attributes["session.id"] == second.attributes["session.id"] != third.attributes["session.id"]
    assert len({s.context.trace_id for s in (first, second, third)}) == 3
    for span, phase in zip((first, second, third), ("CONFIRM", "BUILD", "TESTED"), strict=True):
        assert json.loads(span.attributes["langfuse.observation.output"]) == {
            "phase": phase, "step_count": 6, "exception_count": 0, "outcome": "ok"}


def test_model_failure_survives_and_does_not_capture_headers_or_body(monkeypatch, captured):
    calls = []

    def fail(*args, **kwargs):
        calls.append(1)
        return httpx.Response(429, request=httpx.Request("POST", "https://example.invalid/SECRET_MARKER"),
                              json={"detail": "SECRET_MARKER"})

    monkeypatch.setattr(httpx, "post", fail)
    monkeypatch.setattr(model_api, "key_for", lambda _: {"Authorization": "SECRET_MARKER"})
    with pytest.raises(httpx.HTTPStatusError):
        with telemetry.root(app.state.tracing, "pip.chat", uuid4().hex):
            model_api.send({"model": model_api.REASONER, "input": "SECRET_MARKER"}, 3)
    generation, root = captured()
    assert len(calls) == 1 and generation.parent == root.context
    assert json.loads(generation.attributes["langfuse.observation.output"])["http_status"] == 429
    for span in (generation, root):
        assert span.attributes["langfuse.observation.level"] == "ERROR"
        assert "SECRET_MARKER" not in span.to_json()


def io_fields(span, name):
    return json.loads(span.attributes["langfuse.observation." + name])


def test_opted_in_real_wire_and_tool_results_remain_private(captured, monkeypatch):
    app.state.tracing.capture_io = True
    secret = "CONFIDENTIAL_MARKER"
    conversation = {"latest_user_message": "Đối chiếu hóa đơn", "credentials": {"key": secret},
                    "references": [{"text": secret}], "note": "Bearer " + secret}
    request = {"model": model_api.REASONER, "instructions": "Ask for a PO.", "tools": [{"name": "query_table"}],
               "input": [{"role": "user", "content": json.dumps(conversation)},
                         {"type": "reasoning", "encrypted_content": secret},
                         {"role": "user", "content": [{"type": "input_text", "text": "Test."}]}],
               "reasoning": {"effort": "medium"}, "max_output_tokens": 12000}
    fn = {"type": "function_call", "name": "query_table", "call_id": "call_test",
          "arguments": json.dumps({"source": "orders", "api_key": secret})}
    call = {"id": fn["call_id"], "type": "function",
            "function": {"name": fn["name"], "arguments": fn["arguments"]}}
    data = {"choices": [{"finish_reason": "tool_calls", "message": {"reasoning_content": secret,
                                                                    "tool_calls": [call]}}],
            "usage": {"prompt_tokens": 6, "completion_tokens": 8, "total_tokens": 14}}
    monkeypatch.setattr(model_api, "key_for", lambda _: {"Authorization": secret})

    def provider(url, **kwargs):
        assert kwargs["json"] == model_api.chat_request(request) and kwargs["headers"]["Authorization"] == secret
        return httpx.Response(200, json=data, request=httpx.Request("POST", url))

    monkeypatch.setattr(httpx, "post", provider)
    rows = {"rows": [{"code": "PO-008", "delta": 80000}], "cookie": secret}
    with telemetry.root(app.state.tracing, "pip.chat", "someone"):
        raw, _, _ = model_api.send(request, 3)
        assert raw == model_api.normalize(data, request)
        result = telemetry.tool_call("query_table", raw["output"][0], lambda args: rows)
        assert result is rows and result["cookie"] == secret
    model, tool, root = captured()
    logged = io_fields(model, "input")["request"]
    assert logged["messages"][0]["content"] == request["instructions"]
    assert logged["tools"][0]["function"] == request["tools"][0]
    assert logged["reasoning_effort"] == "high"
    assert json.loads(logged["messages"][1]["content"])["latest_user_message"] == "Đối chiếu hóa đơn"
    answer = io_fields(model, "output")["response"]
    assert answer["choices"][0]["message"]["tool_calls"][0]["function"]["name"] == "query_table"
    assert json.loads(answer["choices"][0]["message"]["tool_calls"][0]["function"]["arguments"]) == {"source": "orders"}
    assert io_fields(tool, "input")["input"] == {"call_id": "call_test", "arguments": {"source": "orders"}}
    assert io_fields(tool, "output")["result"] == {"rows": rows["rows"]}
    assert all(secret not in span.to_json() for span in (model, tool, root))


def test_structured_tool_and_translated_chat_payload(captured, monkeypatch):
    app.state.tracing.capture_io = True
    wire = {"model": model_api.VISION, "messages": [{"role": "user", "content": "test"}]}
    monkeypatch.setattr(model_api, "key_for", lambda _: {})
    monkeypatch.setattr(model_api, "chat_request", lambda _: wire)
    msg = {"content": "ok", "reasoning_content": "PRIVATE_THOUGHT"}
    raw = {"choices": [{"message": msg, "finish_reason": "stop"}],
           "usage": {"prompt_tokens": 10, "completion_tokens": 2}}
    monkeypatch.setattr(httpx, "post", lambda url, **kw: httpx.Response(
        200, json=raw, request=httpx.Request("POST", url)))
    with telemetry.root(app.state.tracing, "pip.chat", "session"):
        response, _, _ = model_api.send({"model": model_api.VISION, "input": "test"}, 2)
        assert response["output"][0]["content"][0]["text"] == "ok"
        call = {"call_id": "b", "arguments": '{"verdict":"pass"}'}
        assert telemetry.tool_call("review_project", call, structured=True) == {"verdict": "pass"}
    model, tool, _ = captured()
    assert io_fields(model, "input")["request"] == wire
    assert io_fields(model, "output")["response"]["choices"][0]["message"] == {"content": "ok"}
    assert io_fields(tool, "input")["structured"] is True
    assert io_fields(tool, "output")["result"] == {"verdict": "pass"}


@pytest.mark.parametrize("demo", [True, False])
def test_workspace_and_attachment_turns_stay_metadata_only(demo, captured):
    app.state.tracing.capture_io = True
    ref = {"name": "doc.txt", "text": "PRIVATE_TURN", "clipped": False}
    body = PipChat(message="PRIVATE_TURN", locale="vi",
                   view={"page": "workspace", "workspaceDemo": "invoice"} if demo else
                        {"page": "assistant", "discovery": True},
                   references=[] if demo else [ref])

    def chat(session, request):
        with telemetry.observe("factory.precheck", "agent", payload={"brief": request.message}) as record:
            record["payload"] = request.message
        return {"reply": request.message}

    assert traced("pip.chat", chat, 1, body, Response())["reply"] == "PRIVATE_TURN"
    assert all("PRIVATE_TURN" not in s.to_json() for s in captured())


def test_scrubbing_nested_tools_and_size_cap():
    from factory.adapters.trace_content import MAX_BYTES, sanitized

    row = {"X-Recorder-Session": "SENSITIVE", "secret_key": "SENSITIVE", "provider_message": "SENSITIVE",
           "url": "https://name:SENSITIVE@example.test/report?token=SENSITIVE",
           "note": "text SENSITIVE@example.test", "token": "SENSITIVE", "value": "sk-test-SENSITIVE",
           "img": "data:image/png;base64,SENSITIVE", "amount": 240080000}
    packet = {"output": json.dumps([{"content": json.dumps(row)}])}
    redacted = sanitized(packet)
    assert "SENSITIVE" not in json.dumps(redacted)
    assert "240080000" in json.dumps(redacted) and "SENSITIVE" in str(packet)
    assert sanitized({"text": "x" * MAX_BYTES})["omitted"] == "size_limit"
    assert sanitized({"opaque": object()}) == {"omitted": "invalid_payload"}
    assert sanitized({"reasoning": "high"}) == {"reasoning": "high"}
    assert sanitized({"reasoning": "private thoughts"}) == {}


def test_execution_logs_real_operator_input_and_output_once(captured, monkeypatch):
    from factory.domain.sheets import Program, compile_sheet
    from factory.sovereign import teaching

    app.state.tracing.capture_io = True
    catalog = {"edition": "qa", "skills": {k: k for k in ("read", "compute", "filter", "output")},
               "tables": {"orders": {"binding": "qa", "fields": {"billed": "number", "amount": "number"},
                                     "rows": [{"billed": 7, "amount": 7}, {"billed": 8, "amount": 11}]}}}
    program = Program(source="orders", steps=[
        {"skill": "compute", "args": ["billed", "-", "$amount", "delta"]},
        {"skill": "filter", "args": ["delta", "!=", "0"]}])
    query = teaching.compile_query(compile_sheet(catalog, program), catalog, workspace=False)
    calls = []
    original = teaching.apply_step

    def run(*args):
        calls.append(args[3].skill)
        return original(*args)

    monkeypatch.setattr(teaching, "apply_step", run)
    with telemetry.root(app.state.tracing, "factory.run", "session"):
        r = teaching.executable(query, catalog).invoke({"source": {"batch": "sample"}})
    assert calls == ["compute", "filter"]
    read, compute, filtered, output, root = captured()
    assert all(x.parent == root.context for x in (read, compute, filtered, output))
    assert io_fields(compute, "input")["input"]["table"] == io_fields(read, "output")["result"]
    assert io_fields(filtered, "input")["input"]["table"] == io_fields(compute, "output")["result"]
    assert io_fields(filtered, "output")["result"]["rows"] == [{"billed": 8, "amount": 11, "delta": -3}]
    assert io_fields(output, "output")["result"] == r["result"]


def test_runtime_links_resume_after_review_without_replaying(captured, tmp_path):
    from types import SimpleNamespace
    from factory.adapters.runtime_links import RuntimeLinks
    from factory.entrypoints.runtime import Links, RuntimeEvent, links, report

    request, session = SimpleNamespace(app=app), uuid4()
    sink = app.state.tracing
    sink.capture_io = True
    url = "https://example.test/project/qa/traces"
    sink.links = RuntimeLinks(url, "test-8104", tmp_path)
    run = uuid4().hex
    gate = dict(node="review", skill="hitl", parents=["source"], inputs=["QA 42", "password=do-not-log"],
                input_count=2, outputs=[], output_count=0, label="Review", parameter="", duration_us=5,
                truncated=False, outcome="waiting")
    event = RuntimeEvent(runtime=dict(run_id=run, agent_id="qa", agent_version=2, agent_name="Synthetic",
                                      trigger="Canvas"), status="REVIEW", private=False, steps=[gate])
    first = report(session, request, event)["trace"]
    sink.links = RuntimeLinks(url, "test-8104", tmp_path)
    assert links(session, request, Links(runs=[run, uuid4().hex]))["links"] == {run: first}
    assert sink.links.parent(run, "factory.table:qa") is None
    event.status, event.decision = "COMPLETED", "approved"
    event.steps[0].outcome = "approved"
    event.steps[0].outputs = ["QA 42"]
    event.steps[0].output_count = 1
    assert report(uuid4(), request, event)["trace"] == first
    paused, original, approved, resumed = captured()
    assert first == format(original.context.trace_id, "032x")
    assert resumed.parent.span_id == original.context.span_id
    assert approved.parent.span_id == resumed.context.span_id
    assert io_fields(paused, "input")["input"]["rows"][0] == "QA 42"
    assert io_fields(approved, "output")["result"]["rows"] == ["QA 42"]
    assert "do-not-log" not in str([dict(s.attributes) for s in captured()])
    event.runtime.run_id = uuid4().hex
    event.private, event.decision = True, ""
    assert report(session, request, event)["trace"] != first
    for span in captured()[-2:]:
        assert "QA 42" not in str(span.attributes)


def test_runtime_links_are_optional_and_never_client_urls(tmp_path):
    from factory.adapters.runtime_links import RuntimeLinks
    from factory.application.ports.studio import Receipt
    from factory.entrypoints.runtime import Links
    from pydantic import ValidationError

    receipt = dict(at=1, version=1, trigger="Manual", action="report", summary="QA", lines=[], next="")
    assert Receipt(**receipt).traceRun is None
    with pytest.raises(ValidationError):
        Receipt(**receipt, traceRun="https://unsafe.test")
    with pytest.raises(ValidationError):
        Links(runs=[uuid4().hex] * 33)
    with pytest.raises(ValueError):
        RuntimeLinks("http://unsafe.test/project/test/traces", "test-8104", tmp_path)
