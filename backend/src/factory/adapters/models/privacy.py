"""Protect text on the wire without treating transport identifiers as customer data."""
import json
import base64

from factory.application.services.privacy import detector, protect_text, semantic
from factory.domain.privacy import protect_text as redact

from .output_schema import validate_json
from ..media_privacy import verify_media


def _text_fields(item, fields):
    return {**item, **{key: protect_text(item[key]) for key in fields if isinstance(item.get(key), str)}}


def _message(item):
    if isinstance(item, str):  # batch embeddings
        return protect_text(item)
    if not isinstance(item, dict):
        return item
    if item.get("type") in {"input_image", "image_url"}:
        url = item.get("image_url")
        url = url.get("url") if isinstance(url, dict) else url
        if not isinstance(url, str) or not url.startswith(("data:image/jpeg;base64,", "data:image/png;base64,")):
            raise ValueError("UNINSPECTED_MEDIA")
        verify_media("image", base64.b64decode(url.split(",", 1)[1], validate=True))
    # A provider's opaque reasoning reference is scoped to its own tool loop. Preserve it,
    # IDs and function names. Media uses the explicit consent + visual preprocessing path.
    result = _text_fields(item, ("content", "text", "arguments", "output"))
    # Tool adapters normally stringify their results. Also handle structured results
    # without changing the wire type or treating nested business rows as protocol data.
    for key in ("output", "arguments"):
        if isinstance(item.get(key), (list, dict)):
            result[key] = json.loads(protect_text(json.dumps(item[key], ensure_ascii=False)))
    if isinstance(item.get("content"), list):
        result["content"] = [_message(x) for x in item["content"]]
    if isinstance(item.get("tool_calls"), list):
        result["tool_calls"] = [
            {**call, "function": _text_fields(call["function"], ("arguments",))}
            for call in item["tool_calls"]
        ]
    return result


def _check_literals(schema):
    # User-defined column names can enter an enum. Changing a literal would
    # silently change the contract, so refuse to send such requests instead.
    if isinstance(schema, list):
        for item in schema:
            _check_literals(item)
    elif isinstance(schema, dict):
        for key, item in schema.items():
            if key in {"enum", "const", "examples", "default"}:
                encoded = json.dumps(item, ensure_ascii=False)
                if redact(encoded) != encoded:
                    raise ValueError("Sensitive schema value")
            elif isinstance(item, (dict, list)):
                _check_literals(item)


def protected_request(body):
    """Run once per outbound attempt, including retries, fallback and tool result turns.

    The service recognizes nested text/JSON. Local schemas and the original untrusted
    evidence must remain intact for validation, exact citations and retries.
    """
    result = _text_fields(body, ("instructions", "input"))
    for key in ("tools", "response_format"):
        _check_literals(body.get(key))
    for key in ("messages", "input"):
        if isinstance(body.get(key), list):
            result[key] = [_message(item) for item in body[key]]
    return result


def _prose(value, field=""):
    if isinstance(value, list):
        return [_prose(v, field) for v in value]
    if isinstance(value, dict):
        return {k: _prose(v, k) for k, v in value.items()}
    if isinstance(value, str) and field in {"reply", "message", "answer", "body", "question", "subject",
                                           "text", "prompt", "user", "assistant", "choices", "brief"}:
        return semantic(value)
    return value


def protected_json(raw, contract, *, tool=False):
    """Validate before transformation (duplicate keys, types, bounds), then verify the
    exact bytes the tool/parser will receive if a sensitive value changed.
    """
    value = validate_json(raw, contract, tool=tool)
    safe = protect_text(raw)
    if detector():
        parsed = value if safe == raw else validate_json(safe, contract, tool=tool)
        clean = _prose(parsed)
        if clean != parsed:
            safe = json.dumps(clean, ensure_ascii=False, separators=(",", ":"))
    if safe != raw:
        value = validate_json(safe, contract, tool=tool)
    return safe, value
