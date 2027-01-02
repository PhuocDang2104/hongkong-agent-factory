"""One read-only Proactive generation via OpenRouter's pinned Gemini Helium Vertex endpoint."""
import os

import httpx

from factory.application.telemetry import observe
from .model_api import DEEPSEEK_FLASH, PLANNER, ROUTER, VERTEX, VISION, key_for, normalize, planning_model, planning_options
from .model_retry import current_attempt, is_fallback
from .output_schema import validate_json
from .privacy import protected_request


MODEL = PLANNER
ENDPOINT = VERTEX
FALLBACK = DEEPSEEK_FLASH


class VertexConfigurationError(ValueError):
    """A routing or credential failure is not a request to repair the output."""


class VertexNotConfigured(VertexConfigurationError):
    """The operator has not mounted the OpenRouter credential."""


class VertexBlocked(ValueError):
    """A policy rejection must not trigger another provider."""


def is_configured():
    return bool(os.getenv("OPENROUTER_API_KEY_FILE"))


def _headers():
    if not is_configured():
        raise VertexNotConfigured("OpenRouter credential is not mounted")
    try:
        return key_for(VISION)
    except (OSError, ValueError):
        raise VertexConfigurationError("Invalid OpenRouter credential") from None


def _body(payload):
    expected = FALLBACK if is_fallback() else planning_model()
    if (payload.get("model") != expected or payload.get("tools") or not isinstance(payload.get("input"), str)
            or not isinstance(payload.get("instructions"), str)):
        raise VertexConfigurationError("Expected a Proactive choice request")
    # Do not forward caller-supplied routing, tools, keys, or fallback model lists.
    body = {
        "model": expected, "stream": False, "max_tokens": payload["max_output_tokens"],
        "messages": [{"role": "system", "content": payload["instructions"]},
                     {"role": "user", "content": payload["input"]}],
        "reasoning": {"effort": "high" if is_fallback() else "minimal"},
    }
    if is_fallback():
        body["provider"] = {"require_parameters": True}
    else:
        body.update(planning_options(expected))
    return body


def _check_route(data):
    # OpenRouter reports Vertex as "Google" and AI Studio as "Google AI Studio".
    expected = FALLBACK if is_fallback() else planning_model()
    if expected != MODEL:
        if data.get("model") != expected or not data.get("provider"):
            raise VertexConfigurationError("Unexpected Proactive model")
    elif data.get("provider") not in ("Google", ENDPOINT) or data.get("model") != MODEL:
        raise VertexConfigurationError("Unexpected OpenRouter provider or model")
    if data.get("error"):
        raise VertexBlocked("Vertex rejected request")
    choices = data.get("choices")
    for choice in choices if isinstance(choices, list) else ():
        if not isinstance(choice, dict):
            continue
        message = choice.get("message")
        if (choice.get("finish_reason") == "content_filter" or choice.get("error")
                or (isinstance(message, dict) and message.get("refusal"))
                or choice.get("native_finish_reason") in (
                    "SAFETY", "RECITATION", "BLOCKLIST", "PROHIBITED_CONTENT", "SPII", "MODEL_ARMOR")):
            raise VertexBlocked("Vertex rejected response")


def request(payload, timeout):
    """The shared retry policy owns the deadline, output repair and any explicit fallback."""
    if timeout <= 0:
        raise TimeoutError("Vertex deadline elapsed")
    body = protected_request(_body(payload))
    with observe("model.generation", "generation", model=body["model"], provider="openrouter",
                 attempt=current_attempt(), fallback=is_fallback(), payload=body) as record:
        response = httpx.post(ROUTER + "/chat/completions", headers=_headers(), json=body,
                              timeout=httpx.Timeout(timeout, connect=min(timeout, 3)),
                              trust_env=False, follow_redirects=False)
        record["http_status"] = response.status_code
        response.raise_for_status()
        data = validate_json(response.text, {"type": "json_object"})
        _check_route(data)
        result = normalize(data, {"model": body["model"], "tool_choice": "none"})
        # Capture visible output and counters only. Never export the provider's raw message.
        usage = {key: result["usage"][src] for key, src in (("input", "input_tokens"),
                                                            ("output", "output_tokens"),
                                                            ("total", "total_tokens"))
                 if type(result["usage"].get(src)) is int and result["usage"][src] >= 0}
        record.update(usage=usage, served_model=data["model"],
                      payload={"model": body["model"], "provider": data["provider"], "output": result["output"]})
        result["usage"] = {key + "_tokens": count for key, count in usage.items()}
        return result
