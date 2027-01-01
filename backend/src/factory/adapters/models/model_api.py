"""Server-side provider selection. Never retry a request with a different provider."""
import json
import os
import re
from base64 import b64encode

import httpx

from factory.application.telemetry import observe
from factory.settings import secret

KIMI = "https://api.scnet.ai/api/llm/v1/chat/completions"
REASONER = "Kimi-K3.1-Pro"
ROUTER = "https://openrouter.ai/api/v1"
LIVE = "qwen/qwen3.8-omni-flash-realtime"
REALTIME_URL = "wss://openrouter.ai/api/alpha/realtime?model=" + LIVE
ASR = "qwen/qwen-audio-3.1-asr-flash"
TTS = "qwen/qwen-audio-3.1-tts-flash"
EMBEDDING = "qwen/qwen3-embedding-8b"
VISION = OCR = "qwen/qwen3.7-plus"
DEEPSEEK = "https://api.deepseek.com/chat/completions"
QWEN = "https://dashscope-intl.aliyuncs.com/compatible-mode/v1"


class ModelConfigurationError(ValueError):
    """A local configuration failure, independent of the provider's response."""


def configured(name: str) -> str:
    if not os.getenv(name + "_FILE"):
        return ""
    value = secret(name)
    if value and (not value.isascii() or not value.isprintable() or " " in value):
        raise ModelConfigurationError("Invalid model configuration")
    return value


def qwen_base():
    # A workspace identifier can select an approved regional endpoint, never an arbitrary host.
    scope = configured("QWEN_WORKSPACE")
    if not scope:
        return QWEN
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,61}[a-z0-9]\.(ap-southeast-1|cn-hongkong)", scope):
        raise ValueError("Invalid model workspace")
    return f"https://{scope}.maas.aliyuncs.com/compatible-mode/v1"


def profiles():
    # The endpoints are pinned. Missing credentials never reroute an employee's brief.
    return REASONER, VISION, VISION


def key_for(model):
    if model == REASONER:
        name = "SCNETAI_API_KEY"
    elif model in {ASR, LIVE, TTS, VISION, EMBEDDING}:
        name = "OPENROUTER_API_KEY"
    else:
        raise ValueError("Unsupported model")
    key = configured(name)
    if not key:
        raise ModelConfigurationError("Missing model credential")
    return {"Authorization": "Bearer " + key}


def audio_request(mime, data):
    fmt = mime.split(";")[0].split("/")[-1]
    return {"model": ASR, "input_audio": {"format": fmt, "data": b64encode(data).decode("ascii")}}


def _messages(payload):
    instructions = payload.get("instructions", "")
    fmt = payload.get("text", {}).get("format", {})
    if fmt.get("schema"):
        instructions += "\nReply with only JSON matching this schema:\n" + json.dumps(fmt["schema"])
    messages = [{"role": "system", "content": instructions}] if instructions else []
    items = payload["input"]
    if isinstance(items, str):
        items = [{"role": "user", "content": items}]
    for item in items:
        kind = item.get("type")
        if kind == "function_call_output":
            messages.append({"role": "tool", "tool_call_id": item["call_id"], "content": item["output"]})
        elif kind == "function_call":
            if "provider_message" in item and payload["model"] == REASONER:
                messages.append(item["provider_message"])
                continue
            call = {"id": item["call_id"], "type": "function",
                    "function": {"name": item["name"], "arguments": item["arguments"]}}
            messages.append({"role": "assistant", "content": None, "tool_calls": [call]})
        elif kind != "reasoning":
            content = item["content"]
            if isinstance(content, list):
                parts = []
                for part in content:
                    if part["type"] in ("input_text", "output_text"):
                        parts.append({"type": "text", "text": part["text"]})
                    elif part["type"] == "input_image" and part["image_url"].startswith("data:image/"):
                        parts.append({"type": "image_url", "image_url": {"url": part["image_url"]}})
                    elif part["type"] == "input_file" and part["file_data"].startswith("data:application/pdf;base64,"):
                        parts.append({"type": "file", "file": {"filename": "sample.pdf", "file_data": part["file_data"]}})
                    else:
                        raise ValueError("Unsupported multimodal input")
                content = parts
            messages.append({"role": item["role"], "content": content})
    return messages


def chat_request(payload):
    model = payload["model"]
    messages = _messages(payload)
    body = {"model": model, "messages": messages, "stream": False,
            "max_tokens": payload.get("max_output_tokens", 4096)}
    if model == REASONER:
        # Thinking is mandatory for K3.1. The completion budget includes reasoning tokens.
        effort = payload.get("reasoning", {}).get("effort", "high")
        body["reasoning_effort"] = {"minimal": "low", "low": "low", "max": "max"}.get(effort, "high")
        body["max_completion_tokens"] = body.pop("max_tokens") + (2048 if effort == "low" else 8192)
    elif model == VISION:
        body["reasoning"] = {"enabled": False}
        if any(p.get("type") == "file" for m in messages if isinstance(m["content"], list) for p in m["content"]):
            body["plugins"] = [{"id": "file-parser", "pdf": {"engine": "pdf-text"}}]
    else:
        raise ValueError("Unsupported chat model")
    choice = payload.get("tool_choice", "auto")
    if payload.get("tools") and choice != "none":
        body["tools"] = [{"type": "function", "function": {
            k: fn[k] for k in ("name", "description", "parameters") if k in fn
        }} for fn in payload["tools"]]
        if model != REASONER and choice == "required" and len(body["tools"]) == 1:
            name = body["tools"][0]["function"]["name"]
            body["tool_choice"] = {"type": "function", "function": {"name": name}}
        else:
            body["tool_choice"] = choice
        if model != REASONER:
            body["parallel_tool_calls"] = False
    elif payload.get("text", {}).get("format", {}).get("type") in ("json_object", "json_schema"):
        body["response_format"] = {"type": "json_object"}
    return body


def normalize(data, payload):
    # Preserve the Factory envelope so its typed parsers and policy checks still run.
    if not isinstance(data, dict) or not data.get("choices"):
        raise ValueError("Missing model response")
    choice = data["choices"][0]
    if choice.get("finish_reason") not in ("stop", "tool_calls"):
        raise ValueError("Incomplete generation")
    message = choice["message"]
    calls = message.get("tool_calls") or []
    if len(calls) > 1 or (not calls and payload.get("tool_choice") == "required"):
        raise ValueError("Expected one tool call")
    allowed = {t["name"] for t in payload.get("tools", [])}
    output = []
    for item in calls:
        fn = item["function"]
        if (fn["name"] not in allowed or payload.get("tool_choice") == "none"
                or not isinstance(json.loads(fn["arguments"]), dict)):
            raise ValueError("Invalid tool call")
        output.append({"type": "function_call", "call_id": item["id"], "name": fn["name"],
                       "arguments": fn["arguments"]})
        # Kept within the ephemeral tool loop, never included in a Studio answer.
        if payload["model"] == REASONER:
            output[-1]["provider_message"] = message
    if not output:
        content = message["content"]
        if not isinstance(content, str) or not content.strip():
            raise ValueError("Missing text")
        if payload.get("text", {}).get("format", {}).get("schema"):
            json.loads(content)
        output.append({"type": "message", "role": "assistant",
                       "content": [{"type": "output_text", "text": content}]})
    usage = data.get("usage") or {}
    return {"status": "completed", "output": output, "id": data.get("id", ""),
            "model": payload["model"], "usage": {**usage, "input_tokens": usage.get("prompt_tokens", 0),
                "output_tokens": usage.get("completion_tokens", 0)}}


def send(payload, timeout, path="responses"):
    model = payload["model"]
    if path == "responses":
        if model not in {REASONER, VISION}:
            raise ValueError("Unsupported chat model")
        inputs = payload["input"]
        if isinstance(inputs, list) and any(
            p.get("type") in {"input_file", "input_image"} for m in inputs
            if isinstance(m.get("content"), list) for p in m["content"]
        ):
            model = VISION
            payload = {**payload, "model": model}
        url = KIMI if model == REASONER else ROUTER + "/chat/completions"
        body = chat_request(payload)
    elif path == "embeddings" and model == EMBEDDING:
        url, body = ROUTER + "/embeddings", payload
    else:
        raise ValueError("Unsupported model operation")
    provider = "scnetai" if model == REASONER else "openrouter"
    kind = "embedding" if path == "embeddings" else "generation"
    with observe("model." + kind, kind, model=model, provider=provider, payload=body) as record:
        response = httpx.post(url, headers=key_for(model), timeout=timeout, trust_env=False, json=body)
        record["http_status"] = getattr(response, "status_code", None)
        response.raise_for_status()
        data = response.json()
        if isinstance(data, dict):
            # Capture visible provider output before the chat-completions adapter normalizes it.
            record["payload"] = {k: data[k] for k in ("object", "model", "status", "incomplete_details",
                                                     "output", "choices", "usage") if k in data}
        usage = data.get("usage") if isinstance(data, dict) else None
        if isinstance(usage, dict):
            record["usage"] = {"input": usage.get("input_tokens", usage.get("prompt_tokens")),
                               "output": usage.get("output_tokens", usage.get("completion_tokens")),
                               "total": usage.get("total_tokens")}
        if path == "responses":
            data = normalize(data, payload)
        if data.get("status") in {"incomplete", "failed"}:
            record.update(outcome="error", error_type="IncompleteGeneration")
        return data, response.headers.get("x-request-id") or data.get("id") or "", model
