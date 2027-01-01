"""Synthetic responses exercise the actual boundary before a tool or reviewer sees model data."""
import json
from copy import deepcopy

import pytest
from pydantic import BaseModel, ConfigDict, model_validator

from factory.adapters.models import model_api as api
from factory.adapters.models.output_schema import InvalidModelOutput, ValidatedContract


class Response(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    left: int
    right: int

    @model_validator(mode="after")
    def ordered(self):
        if self.left > self.right:
            raise ValueError("PRIVATE cross-field diagnostic")
        return self


SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["steps"],
    "properties": {
        "steps": {"type": "array", "items": {"$ref": "#/$defs/Step"}, "minItems": 1},
        "optional": {"type": ["string", "null"]},
    },
    "$defs": {"Step": {"type": "object", "additionalProperties": False, "required": ["operation"],
                       "properties": {"operation": {"type": "string", "enum": ["read"]}}}},
}


def payload(tool, schema=SCHEMA, model=api.REASONER, validate=None):
    request = dict(model=model, input="Synthetic sample")
    contract = {"type": "function" if tool else "json_schema", "name": "sample", "strict": True,
                ("parameters" if tool else "schema"): schema}
    if validate:
        contract = ValidatedContract(contract, validate)
    if tool:
        request.update(tools=[contract], tool_choice="required")
    else:
        request["text"] = {"format": contract}
    return request


def answer(raw, tool):
    message = {"role": "assistant", "content": raw}
    if tool:
        fn = {"name": "sample", "arguments": raw}
        message = {"tool_calls": [{"type": "function", "id": "lookup", "function": fn}]}
    return {"choices": [{"message": message, "finish_reason": "tool_calls" if tool else "stop"}]}


@pytest.mark.parametrize("tool", [True, False])
@pytest.mark.parametrize("raw,code,path", [
    ('{"steps":[', "invalid_json", "$"),
    ('{"steps":[],"steps":[{"operation":"read"}]}', "duplicate_key", "$"),
    ('{"steps":[{"operation":"read","operation":"PRIVATE"}]}', "duplicate_key", "$"),
    ('{"steps":[{"operation":NaN}]}', "invalid_number", "$"),
    ('{"steps":[{"operation":1e999}]}', "invalid_number", "$"),
    ('{"steps":[]}', "minItems", "$.steps"),
    ('{"steps":[{}]}', "required", "$.steps[0].operation"),
    ('{"steps":[{"operation":"PRIVATE"}]}', "enum", "$.steps[0].operation"),
    ('{"steps":[{"operation":false}]}', "type", "$.steps[0].operation"),
    ('{"steps":[{"operation":"read","PRIVATE":true}]}', "additionalProperties", "$.steps[0]"),
])
def test_local_check_uses_original_contract_and_never_exposes_values(tool, raw, code, path):
    with pytest.raises(InvalidModelOutput) as caught:
        api.normalize(answer(raw, tool), payload(tool))
    assert (caught.value.code, caught.value.path) == (code, path)
    assert "PRIVATE" not in str(caught.value)


@pytest.mark.parametrize("model", [api.REASONER, api.VISION])
def test_native_schema_and_explicit_json_mode_fallback_enforce_the_same_rules(model):
    request = payload(False, model=model)
    body = api.chat_request(request)
    assert body["response_format"] == {
        "type": "json_schema", "json_schema": {"name": "sample", "strict": True, "schema": SCHEMA}}
    fallback = dict(request, _json_mode_only=True)
    body = api.chat_request(fallback)
    assert body["response_format"] == {"type": "json_object"}
    assert "$defs" in body["messages"][0]["content"] and "_json_mode_only" not in body
    for config in [request, fallback]:
        with pytest.raises(InvalidModelOutput):
            api.normalize(answer('{"steps":[{"operation":"write"}]}', False), config)
        for value in [{}, {"optional": None}]:
            text = json.dumps({"steps": [{"operation": "read"}], **value})
            data = api.normalize(answer(text, False), config)
            assert data["output"][0]["content"][0]["text"] == text


@pytest.mark.parametrize("tool", [True, False])
def test_semantic_validator_stays_local_even_after_copy(tool):
    request = deepcopy(payload(tool, Response.model_json_schema(), validate=Response))
    assert "validator" not in json.dumps(request)
    wire = api.chat_request(request)
    assert "validator" not in json.dumps(wire)
    with pytest.raises(InvalidModelOutput, match="invalid_combination") as caught:
        api.normalize(answer('{"left":2,"right":1}', tool), request)
    assert "PRIVATE" not in str(caught.value)
    valid = api.normalize(answer('{"left":1,"right":2}', tool), request)
    assert valid["status"] == "completed"


def test_schema_validation_never_resolves_external_urls(monkeypatch):
    monkeypatch.setattr("urllib.request.urlopen", lambda *_a, **_k: pytest.fail("remote schema access"))
    request = payload(False, {"$ref": "https://schemas.invalid/other.json"})
    with pytest.raises(ValueError, match="Unresolvable model output schema"):
        api.normalize(answer("{}", False), request)


@pytest.mark.parametrize("message", [
    {"role": "user", "content": "ok"},
    {"tool_calls": {}, "content": "ok"},
    {"tool_calls": [{"type": "function", "function": {"name": "sample", "arguments": "{}"}}]},
    {"tool_calls": [{"id": "1", "function": {"name": [], "arguments": "{}"}}]},
])
def test_non_assistant_or_malformed_tool_output_never_passes_as_text(message):
    with pytest.raises(InvalidModelOutput):
        api.normalize({"choices": [{"message": message, "finish_reason": "stop"}]}, {"model": api.VISION})


def test_plain_json_mode_still_requires_one_object():
    request = {"model": api.VISION, "text": {"format": {"type": "json_object"}}}
    for data in (answer("[]", False), answer("not JSON", False), {"choices": ["invalid"]},
                 {"choices": 2 * answer("{}", False)["choices"]}):
        with pytest.raises(InvalidModelOutput):
            api.normalize(data, request)
