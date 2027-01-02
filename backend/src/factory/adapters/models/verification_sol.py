"""Direct OpenAI Responses adapter for the independent QA checks only."""
import re

import httpx

from factory.application.telemetry import observe
from .model_retry import current_attempt
from .output_schema import InvalidModelOutput, ValidatedContract
from .privacy import protected_json, protected_request

SOL = "gpt-6.2-sol"
_ENDPOINT = "https://api.openai.com/v1/responses"


def _body(payload):
    tools = payload.get("tools")
    if (payload.get("_example_author") is not True or not isinstance(payload.get("input"), str)
            or not isinstance(payload.get("instructions"), str) or payload.get("tool_choice") != "required"
            or not isinstance(tools, list) or len(tools) != 1 or not isinstance(tools[0], ValidatedContract)
            or tools[0].get("name") not in ("identify_result", "check_examples")):
        raise ValueError("Expected a single typed verification request")
    tool = tools[0]
    return {
        "model": SOL, "store": False, "parallel_tool_calls": False,
        "reasoning": {"effort": "low"}, "max_output_tokens": payload["max_output_tokens"],
        "input": payload["input"], "instructions": payload["instructions"],
        "tools": [dict(type="function", name=tool["name"], description=tool["description"],
                       parameters=tool["parameters"], strict=True)],
        "tool_choice": {"type": "function", "name": tool["name"]},
    }


def _call(data, contract):
    if data.get("error") or data.get("status") in ("cancelled", "failed"):
        raise ValueError("Verification request blocked")
    if data.get("status") != "completed" or not isinstance(data.get("output"), list):
        raise InvalidModelOutput("incomplete_generation")
    calls = []
    for item in data["output"]:
        if not isinstance(item, dict):
            raise InvalidModelOutput("invalid_tool_call")
        if item.get("type") == "reasoning":
            continue
        if item.get("type") == "message" and any(
            isinstance(p, dict) and p.get("type") == "refusal" for p in (item.get("content") or [])
        ):
            raise ValueError("Verification refused")
        if (item.get("type") != "function_call" or item.get("status") != "completed"
                or not isinstance(item.get("call_id"), str) or not item["call_id"].strip()
                or item.get("name") != contract["name"]):
            raise InvalidModelOutput("invalid_tool_call")
        calls.append({k: item.get(k) for k in ("type", "call_id", "name", "arguments")})
    if len(calls) != 1:
        raise InvalidModelOutput("invalid_tool_count")
    calls[0]["arguments"], _ = protected_json(calls[0]["arguments"], contract, tool=True)
    return calls


def verify_once(payload, headers, timeout):
    """Use the caller's existing deadline and retry budget. Never export hidden reasoning."""
    body = protected_request(_body(payload))
    with observe("model.generation", "generation", model=SOL, provider="openai", payload=body,
                 attempt=current_attempt(), fallback=False) as record:
        response = httpx.post(_ENDPOINT, headers=headers, json=body, timeout=timeout,
                              trust_env=False, follow_redirects=False)
        record["http_status"] = response.status_code
        response.raise_for_status()
        try:
            data = response.json()
        except (ValueError, RecursionError):
            raise InvalidModelOutput("invalid_envelope") from None
        if not isinstance(data, dict):
            raise InvalidModelOutput("invalid_envelope")
        served = data.get("model")
        if not isinstance(served, str) or not re.fullmatch(re.escape(SOL) + r"(?:-\d{4}-\d{2}-\d{2})?", served):
            raise ValueError("Unexpected verification model")
        usage = data.get("usage") if isinstance(data.get("usage"), dict) else {}
        counts = {key: usage[key + "_tokens"] for key in ("input", "output", "total")
                  if type(usage.get(key + "_tokens")) is int and usage[key + "_tokens"] >= 0}
        record.update(usage=counts, served_model=SOL)
        output = _call(data, payload["tools"][0])
        result = {"status": "completed", "model": served, "output": output,
                  "usage": {key + "_tokens": value for key, value in counts.items()}}
        record["payload"] = result
        return result, response.headers.get("x-request-id") or data.get("id") or "", SOL
