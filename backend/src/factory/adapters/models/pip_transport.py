"""Pip transports for a server-selected model. Only validated calls enter the tool loop."""
import re

import httpx

from factory.application.telemetry import observe

from .model_retry import current_attempt
from .output_schema import InvalidModelOutput
from .privacy import protected_request
from .verification_sol import SOL


def _responses_body(payload):
    items = []
    inputs = payload["input"]
    if isinstance(inputs, str):
        inputs = [{"role": "user", "content": inputs}]
    for x in inputs:
        if x.get("role") == "user" and isinstance(x.get("content"), str):
            items.append({"role": "user", "content": x["content"]})
        elif x.get("type") in ("function_call", "function_call_output", "reasoning"):
            items.append(x)
        else:
            raise ValueError("Unsupported Pip input")
    return dict(model=SOL, store=False, reasoning={"effort": "low"}, instructions=payload["instructions"],
                input=items, tools=[dict(tool, strict=False) for tool in payload["tools"]],
                tool_choice=payload["tool_choice"], parallel_tool_calls=False,
                max_output_tokens=payload["max_output_tokens"])


def _as_completion(data):
    """Reuse the same JSON schema, tool count and context-echo checks as the other routes."""
    if data.get("error") or data.get("status") in ("failed", "cancelled"):
        raise ValueError("Pip request rejected")
    if data.get("status") != "completed" or not isinstance(data.get("output"), list):
        raise InvalidModelOutput("incomplete_generation")
    calls, texts, private = [], [], []
    for item in data["output"]:
        if not isinstance(item, dict):
            raise InvalidModelOutput("invalid_item")
        if item.get("type") == "reasoning":
            if item.get("encrypted_content"):
                private.append({k: item[k] for k in ("type", "id", "encrypted_content", "summary") if k in item})
        elif item.get("type") == "function_call":
            if item.get("status") != "completed":
                raise InvalidModelOutput("invalid_tool_call")
            calls.append(dict(type="function", id=item.get("call_id"),
                              function=dict(name=item.get("name"), arguments=item.get("arguments"))))
        elif item.get("type") == "message" and isinstance(item.get("content"), list):
            for part in item["content"]:
                if isinstance(part, dict) and part.get("type") == "refusal":
                    raise ValueError("Pip declined the request")
                if not isinstance(part, dict) or part.get("type") != "output_text" or not isinstance(part.get("text"), str):
                    raise InvalidModelOutput("invalid_message")
                texts.append(part["text"])
        else:
            raise InvalidModelOutput("unexpected_item")
    message = {"role": "assistant", "content": "\n".join(texts), "tool_calls": calls}
    choice = dict(message=message, finish_reason="tool_calls" if calls else "stop")
    return dict(choices=[choice], id=data.get("id"), usage=data.get("usage")), private if calls else []


def pip_once(payload, headers, timeout, *, router, messages, normalize):
    direct = payload["model"] == SOL
    if direct:
        url, body = "https://api.openai.com/v1/responses", _responses_body(payload)
    else:
        url = router + "/chat/completions"
        tools = [dict(type="function", function={k: tool[k] for k in ("name", "description", "parameters")})
                 for tool in payload["tools"]]
        body = dict(model=payload["model"], messages=messages(payload), tools=tools,
                    reasoning={"effort": "low"}, provider={"require_parameters": True},
                    tool_choice=payload["tool_choice"], max_tokens=payload["max_output_tokens"], stream=False)
    body = protected_request(body)
    with observe("model.generation", "generation", model=body["model"],
                 provider="openai" if direct else "openrouter", attempt=current_attempt(), fallback=False,
                 payload=body) as record:
        response = httpx.post(url, headers=headers, json=body, timeout=timeout, trust_env=False, follow_redirects=False)
        record["http_status"] = response.status_code
        response.raise_for_status()
        try:
            data = response.json()
        except (ValueError, RecursionError):
            raise InvalidModelOutput("invalid_envelope") from None
        if not isinstance(data, dict):
            raise InvalidModelOutput("invalid_envelope")
        served = data.get("model")
        suffix = r"(?:-\d{4}-\d{2}-\d{2})?" if direct else ""
        if (not isinstance(served, str) or not re.fullmatch(re.escape(body["model"]) + suffix, served)
                or not direct and not data.get("provider")):
            raise ValueError("Unexpected Pip route")
        record["served_model"] = body["model"]
        usage = data.get("usage") if isinstance(data.get("usage"), dict) else {}
        record["usage"] = {"input": usage.get("input_tokens", usage.get("prompt_tokens")),
                           "output": usage.get("output_tokens", usage.get("completion_tokens")),
                           "total": usage.get("total_tokens")}
        envelope, private = _as_completion(data) if direct else (data, [])
        result = normalize(envelope, payload)
        record["payload"] = {**result, "output": [{k: v for k, v in item.items() if k != "provider_message"}
                                                  for item in result["output"]]}
        if private:
            result["output"] = private + result["output"]
        return result, response.headers.get("x-request-id") or data.get("id") or "", body["model"]
