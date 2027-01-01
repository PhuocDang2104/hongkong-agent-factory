"""One bounded retry policy for read-only model generations, never tool execution."""
import asyncio
from contextvars import ContextVar
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from time import monotonic, sleep

import httpx
from pydantic import ValidationError

from factory.application.telemetry import observe

from .output_schema import InvalidModelOutput

_active = ContextVar("model_attempt", default=None)
_TRANSIENT = frozenset({408, 429, 500, 502, 503, 504})


def current_attempt():
    return (_active.get() or (1, False))[0]


def is_fallback():
    return (_active.get() or (1, False))[1]


def _delay(exc):
    if isinstance(exc, httpx.TransportError):
        return 0.5
    status = exc.response.status_code
    if status not in _TRANSIENT:
        return None
    value = exc.response.headers.get("retry-after")
    if value:
        try:
            seconds = int(value)
        except ValueError:
            try:
                seconds = (parsedate_to_datetime(value) - datetime.now(UTC)).total_seconds()
            except (TypeError, ValueError, OverflowError):
                seconds = 0
        return max(0, seconds)
    return 2.0 if status == 429 else 0.5


def _unsupported_schema(exc, payload):
    fmt = payload.get("text", {}).get("format", {})
    if fmt.get("type") != "json_schema" or not isinstance(exc, httpx.HTTPStatusError):
        return False
    if exc.response.status_code not in (400, 422):
        return False
    text = exc.response.text[:1024].lower()
    return (any(k in text for k in ("response_format", "json_schema", "structured output"))
            and any(k in text for k in ("unsupported", "not supported", "does not support")))


_RETRYABLE = (InvalidModelOutput, httpx.TransportError, httpx.HTTPStatusError)


def _repair(payload, hint):
    if "messages" in payload:
        system, *history = payload["messages"]
        return {**payload, "messages": [{**system, "content": system["content"] + "\n" + hint}, *history]}
    return {**payload, "instructions": payload.get("instructions", "") + "\n" + hint}


def _next(exc, payload, remaining, fallback_model=None):
    if remaining < 1:
        return None
    if isinstance(exc, (InvalidModelOutput, ValidationError)):
        detail = f"{exc.code} at {exc.path}" if isinstance(exc, InvalidModelOutput) else "invalid_combination"
        hint = f"Invalid output. Correct {detail}. Return only the requested format."
        if isinstance(exc, InvalidModelOutput) and exc.code == "expected_nonempty_unpadded_rows":
            hint += (" Begin each result row with a field label and end with a value or an em dash. "
                     "Remove whitespace at both ends of each row in inputs, expected and reviews.")
        if isinstance(exc, InvalidModelOutput) and exc.code == "context_echo":
            hint = ("Answer the user's latest request directly or call the appropriate tool. "
                    "Do not copy the input JSON, internal state, or the previous invalid reply.")
        elif isinstance(exc, InvalidModelOutput) and exc.code in (
            "invalid_tool_count", "duplicate_tool_id", "mixed_tool_batch",
        ):
            hint = ("No tool from your last response was executed. Call exactly one tool now. "
                    "Wait for its result before requesting another tool.")
        return _repair(payload, hint), 0, False, "format"
    if _unsupported_schema(exc, payload):
        # No change to the contract validated locally.
        return {**payload, "_json_mode_only": True}, 0, False, "compatibility"
    if (payload.get("parallel_tool_calls") is False and isinstance(exc, httpx.HTTPStatusError)
            and exc.response.status_code in (400, 422)
            and "parallel_tool_calls" in exc.response.text[:1024].lower()):
        # Some compatible gateways reject this option. The local batch contract still applies.
        return {k: v for k, v in payload.items() if k != "parallel_tool_calls"}, 0, False, "compatibility"
    delay = _delay(exc)
    if delay is None:
        return None
    if fallback_model and remaining >= 3:
        return {**payload, "model": fallback_model, "reasoning": {"effort": "high"}}, 0, True, "fallback"
    # Keep the Pip transport reserve. Don't automatically re-upload media after a network failure.
    inputs = payload.get("input")
    if isinstance(inputs, list) and any(
        p.get("type") in {"input_image", "input_file", "input_audio"}
        for item in inputs if isinstance(item.get("content"), list) for p in item["content"]
    ):
        return None
    if remaining <= 5 or delay + 2 >= remaining:
        return None
    return payload, delay, False, "transport"


def _note_retry(reason, fallback):
    with observe("model.retry", attempt=2, fallback=fallback, retry_reason=reason):
        pass


def generate(request, payload, seconds, *, fallback_model=None, clock=monotonic, pause=sleep):
    """One deadline across both attempts. The callback must only generate and validate."""
    if _active.get() is not None:
        return request(payload, seconds)
    deadline = clock() + seconds
    fallback = False
    for attempt in (1, 2):
        remaining = deadline - clock()
        if remaining <= 0:
            raise TimeoutError("Model request deadline reached")
        token = _active.set((attempt, fallback))
        try:
            timeout = min(remaining, 9.0) if fallback_model and attempt == 1 else remaining
            return request(payload, timeout)
        except _RETRYABLE as exc:
            plan = _next(exc, payload, deadline-clock(), fallback_model) if attempt == 1 else None
            if plan is None:
                raise
            payload, delay, fallback, reason = plan
        finally:
            _active.reset(token)
        _note_retry(reason, fallback)
        if delay:
            pause(delay)


async def generate_async(request, payload, seconds):
    """The asynchronous intent endpoint shares the policy without blocking the event loop."""
    deadline = monotonic() + seconds
    for attempt in (1, 2):
        remaining = deadline - monotonic()
        if remaining <= 0:
            raise TimeoutError("Model request deadline reached")
        token = _active.set((attempt, False))
        try:
            return await request(payload, remaining)
        except (*_RETRYABLE, ValidationError) as exc:
            plan = _next(exc, payload, deadline-monotonic()) if attempt == 1 else None
            if plan is None:
                raise
            payload, delay, _, reason = plan
        finally:
            _active.reset(token)
        _note_retry(reason, False)
        if delay:
            await asyncio.sleep(delay)
