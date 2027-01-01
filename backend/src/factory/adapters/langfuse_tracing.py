"""Self-hosted Recorder telemetry. Detailed synthetic payloads require a separate opt-in."""
from contextlib import suppress
from hashlib import blake2s
from secrets import token_bytes

from .trace_content import sanitized
from .runtime_links import RuntimeLinks

# Only fields with a known provenance may reach the SDK. Never serialize arbitrary state.
COUNTS = {"attempt", "issue_count", "blocker_count", "reference_count", "history_count",
          "retry_after", "limit", "used", "criteria_checked", "criteria_required", "uncertain_count",
          "step_count", "input_count", "output_count", "exception_count", "http_status", "duration_us", "sequence"}
FLAGS = {"check_only", "prechecked", "cached", "discovery", "creating", "ready", "has_ticket", "combined",
         "has_table", "has_execution", "has_review", "generated_skill", "has_clarification", "changed",
         "supported", "passed", "structured", "fallback"}
VALUES = {
    "reason_code": {"SessionBusy", "CapacityBusy", "HourlyLimit", "conflict", "unverified", "unsupported",
                    "needs_input", "policy_denied", "proposed", "stale", "skipped", "no_change",
                    "intent_only", "invalid_output", "timeout", "transient_error", "verified", "saved",
                    "critique", "unverified_criteria", "business_check", "edit_verified",
                    "advisor_busy", "advisor_unavailable", "invalid_answer", "incomplete_answer",
                    "already_configured", "catalog_changed", "conflicting_values",
                    "edit_permission_required", "edit_upgrade_required", "incomplete_parameters",
                    "incomplete_workflow", "invalid_parameter_value", "manual_action_required",
                    "missing_columns", "missing_value", "no_suggestion", "parameters_selected",
                    "parameters_verified", "requirement_note", "review_locked", "revision_changed",
                    "unsupported_language", "unsupported_operator", "unsupported_parameter", "unsupported_workflow"},
    "retry_reason": {"compatibility", "format", "transport", "fallback"},
    "verdict": {"pass", "clarify", "revise"},
    "outcome": {"passed", "failed", "skipped", "ok", "error", "waiting", "checked", "approved", "rejected",
                "preview", "blocked", "clarify", "ready", "answer", "proposed", "intent_only", "unsupported",
                "policy_denied", "needs_input", "conflict", "transient_error", "no_change", "stale", "verified"},
    "phase": {"CONFIRM", "PROPOSE", "BUILD", "TESTED", "BLOCKED", "APPROVED", "REVIEW"},
    "provider": {"openai", "openrouter", "scnetai", "deepseek", "qwen", "kimi"},
    "language": {"vi", "en"},
}


def facts(fields):
    return {k: v for k, v in fields.items() if
            (k in COUNTS and type(v) is int) or (k in FLAGS and type(v) is bool)
            or (type(v) is str and v in VALUES.get(k, ()))}


def details(kind, fields, capture_io, *, output=False):
    selected = facts(fields)
    if capture_io and fields.get("payload") is not None:
        if kind in ("generation", "embedding"):
            key = "response" if output else "request"
        else:
            key = "result" if output else "input"
        selected[key] = sanitized(fields["payload"])
    return selected


class Observation:
    def __init__(self, span, kind, capture_io):
        self.kind, self.capture_io = kind, capture_io
        self.span, self.trace_id, self.id = span, span.trace_id, span.id
        self.metrics = None

    def end(self, **fields):
        if self.metrics:
            with suppress(Exception):
                self.metrics.end(**fields)
        try:
            result = details(self.kind, {"outcome": "ok", **fields}, self.capture_io, output=True)
            attrs = {"output": result}
            if result["outcome"] == "error":
                attrs.update(level="ERROR", status_message=fields.get("error_type", "Operation failed"))
            usage = {k: v for k, v in fields.get("usage", {}).items()
                     if k in ("input", "output", "total") and type(v) is int and v >= 0}
            if usage:
                attrs["usage_details"] = usage
            if self.kind in ("generation", "embedding"):
                result["usage_missing"] = not {"input", "output"} <= usage.keys()
                if fields.get("served_model"):
                    from .models import model_api
                    if fields["served_model"] in (*model_api.profiles(), model_api.PLANNER, model_api.EMBEDDING,
                                                  model_api.KIMI_FLASH, model_api.DEEPSEEK_FLASH, model_api.SOL):
                        result["served_model"] = fields["served_model"]
            self.span.update(**attrs)
        finally:
            self.span.end()


class LangfuseSink:
    def __init__(self, client, *, capture_io=False, version=None, links=None):
        self.links = links
        self.capture_io = capture_io is True
        self.client = client
        self.version = version
        self.metrics = None
        self.salt = token_bytes(32)

    def start(self, root, session, parent, name, kind, fields):
        from langfuse import propagate_attributes

        # Group the related chat, preview, build and run requests without disclosing a session bearer.
        session_id = blake2s(session.encode(), key=self.salt, digest_size=16).hexdigest()
        source = parent.span if parent else self.client
        options = {"model": fields["model"]} if kind in {"generation", "embedding"} else {}
        content = details(kind, fields, self.capture_io)
        # The v4 observations API exposes version even on an events-only installation.
        runtime = fields.get("runtime") if not parent else None
        previous = None
        if runtime:
            meta = {k: str(runtime[k])[:150] for k in ("agent_id", "agent_version", "run_id", "trigger", "engine")}
            if self.capture_io and runtime.get("agent_name"):
                meta["agent_name"] = str(sanitized(runtime["agent_name"]))[:150]
            options["metadata"] = meta
            owner = meta["engine"] + ":" + meta["agent_id"]
            if self.links and fields.get("resume"):
                with suppress(Exception):
                    previous = self.links.parent(meta["run_id"], owner)
                if previous:
                    options["trace_context"] = previous
        with propagate_attributes(session_id=session_id, trace_name=root, version=self.version):
            span = source.start_observation(name=name, as_type=kind, input=content, **options)
            if runtime and self.links and not previous:
                with suppress(Exception):
                    self.links.remember(meta["run_id"], owner, span.trace_id, span.id)
            observation = Observation(span, kind, self.capture_io)
            if self.metrics:
                with suppress(Exception):
                    stage = self.metrics.start(root, session, parent, name, kind, fields)
                    stage.event.update(id=span.id, trace_id=span.trace_id, release=self.version)
                    observation.metrics = stage
            return observation

    def shutdown(self):
        with suppress(Exception):
            self.client.shutdown()


RECEIVERS = {
    "test-8104": {"http://atoms-lf-bridge:8080", "http://127.0.0.1:3105"},
    "production": {"http://atoms-lf-production:8080"},
}


def connect(config, *, environment):
    # Pin the receiver to the deployment. Never fall back to the SDK's cloud URL.
    endpoint = config["base_url"]
    if endpoint not in RECEIVERS.get(environment, ()):
        raise ValueError("Expected the private Langfuse receiver")
    if not all(type(config[k]) is str and config[k].strip() for k in ("public_key", "secret_key")):
        raise ValueError("Incomplete credentials")
    from langfuse import Langfuse
    from opentelemetry.sdk.trace import TracerProvider

    links = None
    if config.get("trace_url"):
        try:
            links = RuntimeLinks(config["trace_url"], environment)
        except Exception as exc:
            print("Runtime links unavailable", type(exc).__name__, flush=True)
    return LangfuseSink(Langfuse(
        public_key=config["public_key"], secret_key=config["secret_key"], base_url=endpoint,
        environment=environment, release=config["release"], flush_interval=1, flush_at=4, timeout=3,
        tracer_provider=TracerProvider(),
    ), capture_io=config.get("capture_io", False), version=config["release"], links=links)
