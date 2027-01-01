"""Offline checks for the Proactive Vertex-only route through OpenRouter."""
from contextlib import contextmanager

import httpx
import pytest

from factory.adapters.models import vertex_proactive as vertex
from factory.adapters.models.output_schema import InvalidModelOutput


PAYLOAD = {"model": vertex.MODEL, "instructions": "Choose an ID or SKIP.", "input": "Synthetic workflow",
           "max_output_tokens": 12000, "reasoning": {"effort": "low"}}


@pytest.fixture
def mounted(monkeypatch, tmp_path):
    path = tmp_path / "openrouter"
    path.write_text("synthetic-key")
    monkeypatch.setenv("OPENROUTER_API_KEY_FILE", str(path))
    monkeypatch.setenv("SCNETAI_API_KEY_FILE", str(tmp_path / "must-not-read"))
    return path


def response():
    return {"id": "sample", "model": "google/gemini-helium", "provider": "Google",
            "choices": [{"finish_reason": "stop", "native_finish_reason": "STOP",
                         "message": {"role": "assistant", "content": "C2", "reasoning": "hidden-text",
                                     "reasoning_details": [{"data": "private-signature"}]}}],
            "usage": {"prompt_tokens": 55, "completion_tokens": 3, "total_tokens": 58}}


def stub(monkeypatch, data, status=200):
    calls = []

    def post(url, **kwargs):
        calls.append((url, kwargs))
        return httpx.Response(status, request=httpx.Request("POST", url), json=data)

    monkeypatch.setattr(httpx, "post", post)
    return calls


def test_vertex_only_with_minimal_reasoning_and_visible_output(mounted, monkeypatch):
    calls = stub(monkeypatch, response())
    trace = {}

    @contextmanager
    def observe(name, kind, **facts):
        trace.update(name=name, kind=kind, facts=facts, result={})
        yield trace["result"]

    monkeypatch.setattr(vertex, "observe", observe)
    result = vertex.request(PAYLOAD | {"provider": {"only": ["other"]}, "models": ["other"]}, 5)
    (url, kwargs), = calls
    assert url == "https://openrouter.ai/api/v1/chat/completions"
    assert kwargs["headers"] == {"Authorization": "Bearer synthetic-key"}
    assert not kwargs["follow_redirects"] and not kwargs["trust_env"]
    assert kwargs["timeout"].read == 5
    assert kwargs["json"] == {
        "model": "google/gemini-helium", "stream": False, "max_tokens": 12000,
        "reasoning": {"effort": "minimal"},
        "messages": [{"role": "system", "content": PAYLOAD["instructions"]},
                     {"role": "user", "content": PAYLOAD["input"]}],
        "provider": {"only": ["google-vertex/global"], "order": ["google-vertex/global"],
                     "allow_fallbacks": False, "require_parameters": True},
    }
    assert result["output"] == [{"type": "message", "role": "assistant",
                                 "content": [{"type": "output_text", "text": "C2"}]}]
    assert trace["name"] == "model.generation" and trace["kind"] == "generation"
    assert trace["result"]["http_status"] == 200
    assert trace["result"]["usage"] == {"input": 55, "output": 3, "total": 58}
    assert trace["result"]["payload"]["output"] == result["output"]
    for hidden in ("synthetic-key", "hidden-text", "private-signature"):
        assert hidden not in repr((trace, result))


@pytest.mark.parametrize("override", [{"provider": "Google AI Studio"}, {"provider": None},
                                      {"model": "google/another-model"}])
def test_unexpected_model_or_provider_fails_closed(mounted, monkeypatch, override):
    calls = stub(monkeypatch, response() | override)
    with pytest.raises(vertex.VertexConfigurationError):
        vertex.request(PAYLOAD, 5)
    assert len(calls) == 1


@pytest.mark.parametrize("status", [302, 400, 401, 403, 429, 503])
def test_status_preserved_and_no_internal_retry(mounted, monkeypatch, status):
    calls = stub(monkeypatch, {"error": "private-response"}, status)
    with pytest.raises(httpx.HTTPStatusError) as error:
        vertex.request(PAYLOAD, 5)
    assert error.value.response.status_code == status and len(calls) == 1
    assert "private-response" not in str(error.value) and "synthetic-key" not in str(error.value)


@pytest.mark.parametrize("refusal", [{"finish_reason": "content_filter"}, {"native_finish_reason": "SAFETY"},
                                     {"message": {"refusal": "withheld", "content": "C1"}}])
def test_block_cannot_be_reported_as_bad_format(mounted, monkeypatch, refusal):
    data = response()
    data["choices"][0].update(refusal)
    stub(monkeypatch, data)
    with pytest.raises(vertex.VertexBlocked):
        vertex.request(PAYLOAD, 3)


def test_malformed_generation_never_becomes_an_edit(mounted, monkeypatch):
    data = response()
    data["choices"][0]["message"]["tool_calls"] = [
        {"id": "forged", "function": {"name": "propose_canvas_edits", "arguments": "{}"}}]
    stub(monkeypatch, data)
    with pytest.raises(InvalidModelOutput):
        vertex.request(PAYLOAD, 3)


def test_missing_key_invalid_key_or_wrong_scope_never_send(mounted, monkeypatch):
    calls = stub(monkeypatch, response())
    for override in ({"model": "other"}, {"tools": [{}]}, {"input": [{"role": "user"}]}):
        with pytest.raises(vertex.VertexConfigurationError):
            vertex.request(PAYLOAD | override, 5)
    with pytest.raises(TimeoutError):
        vertex.request(PAYLOAD, 0)
    mounted.write_text("invalid key")
    with pytest.raises(vertex.VertexConfigurationError):
        vertex.request(PAYLOAD, 5)
    monkeypatch.delenv("OPENROUTER_API_KEY_FILE")
    assert not vertex.is_configured()
    with pytest.raises(vertex.VertexNotConfigured):
        vertex.request(PAYLOAD, 5)
    assert not calls
