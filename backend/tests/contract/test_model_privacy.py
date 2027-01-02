"""Off-network probes at the provider, retry, tool and telemetry boundaries."""
import asyncio
import json

import httpx
import pytest

from factory.adapters.langfuse_tracing import details
from factory.adapters.models import model_api as api
from factory.adapters.models.privacy import protected_request
from factory.adapters.models.qwen_live import OmniCall
from factory.adapters.trace_content import sanitized
from factory.application.ports.live_voice import VoiceRequest
from factory.application.services.privacy import scope


def test_request_filters_data_not_function_identity_or_schema():
    customer = {"hkid": "EG249780(4)", "amount": 15432780, "credentials": {"key": "sensitive"}}
    arguments = json.dumps({"rows": [customer]})
    contract = {"name": "review", "parameters": {"properties": {"hkid": {"type": "string"}}}}
    body = {"instructions": "Protect records.", "tools": [contract], "input": [
        {"role": "user", "content": json.dumps({"payload": arguments})},
        {"type": "function_call", "name": "review", "call_id": "call_12345678", "arguments": arguments},
        {"type": "function_call_output", "call_id": "call_12345678", "output": arguments},
        {"role": "user", "content": [{"type": "input_text", "text": "HKID is R2349657"}]},
    ]}
    protected = protected_request(body)
    for private in ("EG249780", "sensitive", "R2349657"):
        assert private in json.dumps(body)
        assert private not in json.dumps(protected)
    assert protected["tools"] == [contract]
    assert protected["input"][1]["name"] == "review"
    assert protected["input"][1]["call_id"] == protected["input"][2]["call_id"] == "call_12345678"
    assert json.loads(protected["input"][2]["output"])["rows"][0]["amount"] == 15432780


def test_sensitive_schema_literal_is_blocked_instead_of_silently_rewritten():
    with pytest.raises(ValueError, match="Sensitive schema value"):
        protected_request({"tools": [{"parameters": {"enum": ["amount", "HKID: HZ126531(5)"]}}]})


@pytest.mark.parametrize("model", [api.VISION, api.REASONER])
def test_provider_retry_never_resends_plaintext_or_dispatches_unprotected_output(monkeypatch, model):
    observed = []

    def post(url, **kw):
        observed.append(kw["json"])
        # An incomplete envelope causes one repair. Only the repaired call may enter the tool loop.
        message = {"tool_calls": [{"id": "call-3", "function": {
            "name": "sample", "arguments": '{"note":"HKID: CB681239(2)","order":"PO-7621365"}'}}]}
        result = {} if len(observed) == 1 else {"choices": [{"message": message, "finish_reason": "tool_calls"}]}
        return httpx.Response(200, json=result, request=httpx.Request("POST", url))

    monkeypatch.setattr(api, "key_for", lambda _: {})
    monkeypatch.setattr(httpx, "post", post)
    result, _, _ = api.send({"model": model, "input": "HKID: HZ126531(5)",
                             "tools": [{"name": "sample", "parameters": {"type": "object"}}]}, 10)
    assert len(observed) == 2 and "HZ126531" not in json.dumps(observed)
    assert "CB681239" not in json.dumps(result)
    assert json.loads(result["output"][0]["arguments"])["order"] == "PO-7621365"


def test_langfuse_filters_escaped_arguments_and_nested_fields_in_both_directions():
    payload = {"text": "HKID is C5381231", "references": [{"text": "private extract"}],
               "arguments": json.dumps({"output": json.dumps({"rows": [
                   {"customer_name": "Jesse East", "香港身份證": "CM361943A",
                    "mobile_number": 55667890, "total": 20300105}]})})}
    for output in (True, False):
        record = details("generation", {"payload": payload}, True, output=output)
        copied = record["response" if output else "request"]
        for private in ("C5381231", "private extract", "Jesse East", "CM361943A", "55667890"):
            assert private not in json.dumps(copied)
        assert json.loads(json.loads(copied["arguments"])["output"])["rows"][0]["total"] == 20300105
    assert sanitized({"note": "INV-00876"}) == {"note": "INV-00876"}
    assert sanitized({"arguments": '{"a":"HKID: DM631728(2)","a":"safe"}'}) == {"omitted": "invalid_payload"}


def test_trace_recognizes_bare_name_in_person_records_without_hiding_tool_metadata():
    packet = {"role": "assistant", "tool_calls": [{"type": "function", "function": {
        "name": "lookup", "arguments": json.dumps({"rows": [
            {"name": "Alex Example", "phone": "12345678"},
            {"name": "Product catalog", "total": 86000000},
        ]})}}], "schema": {"name": "lookup", "parameters": {"type": "object"}}}
    safe = sanitized(packet)
    call = safe["tool_calls"][0]["function"]
    assert safe["role"] == "assistant" and safe["schema"] == packet["schema"]
    assert call["name"] == "lookup"
    assert "Alex Example" not in call["arguments"] and "12345678" not in call["arguments"]
    assert json.loads(call["arguments"])["rows"][1] == {"name": "Product catalog", "total": 86000000}


def test_retry_and_tool_aliases_stay_equal_within_one_scope_only():
    body = {"messages": [{"role": "user", "content": "HKID: AF618752(6)"},
                         {"role": "tool", "content": '{"hkid": "AF6187526"}'}]}
    with scope():
        first = protected_request(body)
        assert first == protected_request(body)
        assert first == protected_request(first)
        alias = json.loads(first["messages"][1]["content"])["hkid"]
        assert alias in first["messages"][0]["content"] and "AF618752" not in alias
    with scope():
        assert alias not in json.dumps(protected_request(body))


def test_streaming_caption_is_not_disclosed_in_fragments():
    class Client:
        def __init__(self):
            self.events = []

        async def send(self, event):
            self.events.append(event)

    async def play():
        client = Client()
        call = OmniCall(None, client, VoiceRequest(source="sheet", locale="vi", consent=True), {}, None)
        await call.provider({"type": "response.created", "response": {"id": "m"}})
        for chunk in ("Reviewed HKID: DZ31", "5376(0)"):
            await call.provider({"type": "response.output_audio_transcript.delta", "response_id": "m",
                                 "delta": chunk})
        await call.provider({"type": "response.done", "response": {"id": "m", "status": "completed"}})
        visible = json.dumps(client.events)
        assert "Reviewed" in visible and "DZ31" not in visible and "5376" not in visible

    asyncio.run(play())
