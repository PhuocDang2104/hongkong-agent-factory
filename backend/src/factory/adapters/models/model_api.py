"""Server-side provider selection. Never retry a request with a different provider."""
import json
import os
import re
from base64 import b64encode

import httpx

from factory.application.telemetry import observe
from factory.settings import secret

KIMI = "https://api.moonshot.ai/v1/chat/completions"
REASONER = "kimi-k3.1-pro"
LIVE = "qwen3.5-omni-flash-realtime"
TTS = "qwen3-tts-flash-realtime"
DEEPSEEK = "https://api.deepseek.com/chat/completions"
QWEN = "https://dashscope-intl.aliyuncs.com/compatible-mode/v1"
COMPAT = "https://api.openai.com/v1"
ASR = "qwen3-asr-flash"
OCR = "qwen3.5-ocr"
VISION = "qwen3-vl-plus"


def configured(name: str) -> str:
    if not os.getenv(name + "_FILE"):
        return ""
    value = secret(name)
    if value and (not value.isascii() or not value.isprintable() or " " in value):
        raise ValueError("Invalid model configuration")
    return value


def qwen_base():
    # A workspace identifier can select an approved regional endpoint, never an arbitrary host.
    scope = configured("QWEN_WORKSPACE")
    if not scope:
        return QWEN
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,61}[a-z0-9]\.(ap-southeast-1|cn-hongkong)", scope):
        raise ValueError("Invalid model workspace")
    return f"https://{scope}.maas.aliyuncs.com/compatible-mode/v1"


def audio_url(model: str) -> str:
    if model not in {LIVE, TTS}:
        raise ValueError("Unsupported realtime model")
    host = qwen_base().split("/")[2]
    return f"wss://{host}/api-ws/v1/realtime?model={model}"


def profiles():
    qwen = bool(configured("QWEN_API_KEY"))
    deepseek = bool(configured("DEEPSEEK_API_KEY"))
    planner = "deepseek-v4-pro" if deepseek else "qwen-plus" if qwen else "gpt-6.2-sol"
    assistant = "qwen-plus" if qwen else "deepseek-flash" if deepseek else "gpt-6-luna"
    if configured("KIMI_API_KEY"):
        return REASONER, assistant if qwen or deepseek else REASONER, "qwen-plus" if qwen else REASONER
    return planner, assistant, "qwen-plus" if qwen else "gpt-6.1-terra"


def key_for(model):
    name = ("QWEN_API_KEY" if model.startswith("qwen") or model == "text-embedding-v4"
            else "DEEPSEEK_API_KEY" if model.startswith("deepseek")
            else "KIMI_API_KEY" if model == REASONER else "ATOMS_COMPAT_KEY")
    key = configured(name)
    if not key:
        raise ValueError("Missing model credential")
    return {"Authorization": "Bearer " + key}


def audio_request(mime, data):
    uri = f"data:{mime};base64," + b64encode(data).decode("ascii")
    audio = {"type": "input_audio", "input_audio": {"data": uri}}
    return {"model": ASR, "messages": [{"role": "user", "content": [audio]}], "stream": False}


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
    elif model.startswith("qwen"):
        body["enable_thinking"] = False
    else:
        body["thinking"] = {"type": "disabled"}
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
    if model.startswith(("qwen", "deepseek", "kimi-")) and path == "responses":
        parts = [p for msg in payload["input"] if isinstance(msg, dict) and isinstance(msg.get("content"), list)
                 for p in msg["content"]] if isinstance(payload["input"], list) else []
        if any(p.get("type") == "input_file" for p in parts):
            # The synthetic policy PDF needs the file-capable Responses interface.
            instructions = payload["instructions"] + "\nReturn only JSON matching " + json.dumps(
                payload["text"]["format"]["schema"])
            payload = {"model": OCR, "instructions": instructions, "input": payload["input"],
                       "max_output_tokens": payload["max_output_tokens"], "store": False}
            model = OCR
        elif any(p.get("type") == "input_image" for p in parts):
            model = VISION if configured("QWEN_API_KEY") else REASONER if model == REASONER else "gpt-6.1-terra"
            payload = {**payload, "model": model}
    chat = path == "responses" and model != OCR and model.startswith(("qwen", "deepseek", "kimi-"))
    if model == REASONER:
        url = KIMI
    elif model.startswith("deepseek"):
        url = DEEPSEEK
    elif model.startswith("qwen") or model == "text-embedding-v4":
        url = qwen_base() + ("/chat/completions" if chat else "/" + path)
    else:
        url = COMPAT + "/" + path
    provider = ("kimi" if url == KIMI else "deepseek" if url == DEEPSEEK else
                "openai" if url.startswith(COMPAT) else "qwen")
    kind = "embedding" if path == "embeddings" else "generation"
    # Trace the request after provider routing and formatting, before any headers are added.
    wire = chat_request(payload) if chat else payload
    with observe("model." + kind, kind, model=model, provider=provider, payload=wire) as record:
        response = httpx.post(url, headers=key_for(model), timeout=timeout, trust_env=False, json=wire)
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
        if chat:
            data = normalize(data, payload)
        if data.get("status") in {"incomplete", "failed"}:
            record.update(outcome="error", error_type="IncompleteGeneration")
        return data, response.headers.get("x-request-id") or data.get("id") or "", model
