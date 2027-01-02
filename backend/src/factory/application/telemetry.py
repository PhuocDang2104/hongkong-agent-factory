"""Per-request trace context. Only explicitly selected facts cross the telemetry port."""
from contextlib import contextmanager, suppress
from contextvars import Context, ContextVar
from dataclasses import dataclass
from functools import wraps
from typing import Protocol


class Observation(Protocol):
    trace_id: str
    id: str

    def end(self, **fields): ...


class Sink(Protocol):
    def start(self, root, session, parent, name, kind, fields) -> Observation: ...


@dataclass(frozen=True)
class Scope:
    sink: Sink
    root: str
    session: str
    parent: Observation | None = None
    allow_io: bool = True


_scope: ContextVar[Scope | None] = ContextVar("atoms_observation", default=None)


@contextmanager
def root(sink: Sink, operation: str, session: str, *, allow_io=True, **facts):
    token = _scope.set(Scope(sink, operation, session, allow_io=allow_io))
    try:
        with observe(operation, "agent", **facts) as record:
            yield record
    finally:
        _scope.reset(token)


def recording_io(operation: str) -> bool:
    scope = _scope.get()
    return bool(scope and scope.allow_io and scope.root == operation
                and getattr(scope.sink, "capture_io", False) is True)


def trace_id():
    scope = _scope.get()
    return scope.parent.trace_id if scope and scope.parent else None


@contextmanager
def observe(name, kind="span", **facts):
    """Do not let telemetry errors retry tools, alter results or swallow application exceptions."""
    scope = _scope.get()
    observation = token = None
    changes = {}
    if scope:
        with suppress(Exception):
            if not scope.allow_io:
                facts.pop("payload", None)
            observation = scope.sink.start(scope.root, scope.session, scope.parent, name, kind, facts)
            token = _scope.set(Scope(scope.sink, scope.root, scope.session, observation, scope.allow_io))
    try:
        yield changes
    except BaseException as exc:
        # Never hand exception text or a stack containing a provider response to an exporter.
        if type(exc).__name__ in ("GraphInterrupt", "NodeInterrupt"):
            changes["outcome"] = "waiting"
        else:
            changes.update(outcome="error", error_type=type(exc).__name__)
            if type(exc).__name__ in ("SessionBusy", "CapacityBusy", "HourlyLimit"):
                changes.update(reason_code=type(exc).__name__, retry_after=getattr(exc, "retry_after", None))
        raise
    finally:
        if token is not None:
            _scope.reset(token)
        if observation is not None:
            with suppress(Exception):
                if not scope.allow_io:
                    changes.pop("payload", None)
                observation.end(**changes)


def tool_call(name, call, handler=None, *, structured=False):
    """The caller checks the tool name against its server-defined tools before tracing."""
    import json

    arguments = json.loads(call["arguments"])
    with observe("tool." + name, "tool", structured=structured,
                 payload={"call_id": call.get("call_id"), "arguments": arguments}) as record:
        result = handler(arguments) if handler is not None else arguments
        record["payload"] = result
        if result is None or (isinstance(result, dict) and ("error" in result or "invalid" in result)):
            record.update(outcome="error", error_type="ToolRejected")
        return result


def isolated(fn):
    """Carry the observation and protection scope, leaving checkpoint state behind."""
    from .services import privacy
    scope = _scope.get()
    vault = privacy.current()
    detector = privacy.detector()

    def call(*args, **kwargs):
        _scope.set(scope)
        with privacy.using_detector(detector):
            if vault is not None:
                with privacy.scope(vault):
                    return fn(*args, **kwargs)
            return fn(*args, **kwargs)

    return lambda *args, **kwargs: Context().run(call, *args, **kwargs)


def graph_step(key, handler):
    # Keep LangGraph's (state, runtime: Runtime[...]) signature for dependency injection.
    @wraps(handler)
    def traced(state, runtime):
        kind = {"retrieve": "retriever", "critique": "evaluator"}.get(key, "chain")
        # Project only the handoff, plans and verdicts. A state or runtime dump would expose sessions.
        selected = {"retrieve": ("request",), "refine": ("candidate", "issues"),
                    "critique": ("candidate",), "test": ("candidate",)}
        inputs = {k: state[k] for k in selected.get(key, ()) if k in state}
        with observe("factory." + key, kind, check_only=bool(runtime.context.get("check_only")),
                     prechecked=bool(runtime.context.get("checked_plan")), payload=inputs) as record:
            update = handler(state, runtime)
            result = update.get("result")
            if reason := update.get("reasonCode") or (isinstance(result, dict) and result.get("reasonCode")):
                record["reason_code"] = reason
            record["payload"] = {k: update[k] for k in ("knowledge", "capabilities", "candidate",
                                                       "verdict", "issues", "reasoning") if k in update}
            record.update(attempt=update.get("attempt", state.get("attempt", 0)),
                          verdict=update.get("verdict"), issue_count=len(update.get("issues", ())))
            if key == "test":
                record["outcome"] = "checked" if runtime.context.get("check_only") else "preview"
            elif key == "return_to_pip" or update.get("verdict") == "clarify":
                record["outcome"] = "clarify"
            return update
    return traced
