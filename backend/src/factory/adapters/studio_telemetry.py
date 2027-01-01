"""Content-free Studio spans. The Studio process has no Recorder credentials or Langfuse SDK."""
import json
import os
import re
from time import perf_counter_ns
from uuid import uuid4

from factory.application import telemetry
from .langfuse_tracing import facts


ROUTES = {
    ("POST", "/api/v1/studio/assist"): "studio.assist",
    ("POST", "/api/v1/studio/report"): "studio.report",
    ("POST", "/api/v1/studio/report/review"): "studio.review",
    ("POST", "/api/v1/studio/tracker"): "studio.tracker",
    ("PUT", "/api/v1/studio/workspace"): "studio.commit",
}


def _trusted_model(model):
    from .models import model_api
    return model in (*model_api.profiles(), model_api.PLANNER, model_api.EMBEDDING,
                     model_api.KIMI_FLASH, model_api.DEEPSEEK_FLASH, model_api.SOL)


def summarize_attempts(records):
    """Deduplicate exports, not independent retries. A missing measurement is not zero."""
    seen = set()
    totals = {"input": 0, "output": 0}
    missing = 0
    for r in records:
        if r.get("name") != "model.generation" or r["id"] in seen:
            continue
        seen.add(r["id"])
        u = r.get("usage") or {}
        if any(type(u.get(k)) is not int or u[k] < 0 for k in totals):
            missing += 1
        else:
            for k in totals:
                totals[k] += u[k]
    return {"calls": len(seen), "missing": missing,
            **(dict.fromkeys(totals) if missing or not seen else totals)}


def emit_stage(event):
    print(json.dumps(event, separators=(",", ":")), flush=True)


class _Span:
    def __init__(self, emit, parent, name, fields):
        self.emit = emit
        self.start_ns = perf_counter_ns()
        self.trace_id = parent.trace_id if parent else uuid4().hex
        self.id = uuid4().hex
        self.event = dict(name=name, id=self.id, trace_id=self.trace_id,
                          parent=parent.id if parent else None, **facts(fields))
        if fields.get("model") and _trusted_model(fields["model"]):
            self.event["model"] = fields["model"]

    def end(self, **fields):
        self.event.update(facts(fields))
        usage = {k: v for k, v in (fields.get("usage") or {}).items()
                 if k in ("input", "output", "total") and type(v) is int and v >= 0}
        if self.event["name"] == "model.generation":
            self.event["usage"] = usage
            self.event["usage_missing"] = not {"input", "output"} <= usage.keys()
        if fields.get("served_model") and _trusted_model(fields["served_model"]):
            self.event["served_model"] = fields["served_model"]
        self.event["duration_us"] = (perf_counter_ns() - self.start_ns) // 1000
        self.emit(self.event)


class StudioTelemetry:
    """Uses only server-defined operation names. Never buffer request or response bodies."""

    def __init__(self, app, emit=emit_stage):
        self.app = app
        self.emit = emit

    def start(self, root, session, parent, name, kind, fields):
        if name not in ROUTES.values() and name not in {
            "model.generation", "model.embedding", "model.retry", "studio.decision", "studio.coverage",
            "pip.decision", "pip.assess", "pip.chat", "pip.recommendation", "factory.handoff",
            "factory.plan", "factory.retrieve", "factory.critique", "factory.refine", "factory.precheck",
            "factory.test", "factory.criteria", "factory.examples", "factory.verification", "factory.source_test",
            "factory.business_test", "factory.sandbox_verification", "factory.return_to_pip",
            "factory.preview", "factory.build", "factory.run",
        }:
            name = "studio.step"
        span = _Span(self.emit, parent, name, fields)
        if re.fullmatch(r"[0-9a-f]{40,64}", release := os.getenv("ATOMS_QA_RELEASE", "")):
            span.event["release"] = release
        return span

    async def __call__(self, scope, receive, send):
        operation = ROUTES.get((scope.get("method"), scope.get("path")))
        if not operation or scope["type"] != "http":
            return await self.app(scope, receive, send)

        async def respond(message):
            if message["type"] == "http.response.start":
                stage["http_status"] = message["status"]
                if trace := telemetry.trace_id():
                    message.setdefault("headers", []).append((b"x-atoms-trace-id", trace.encode("ascii")))
            await send(message)

        with telemetry.root(self, operation, "", allow_io=False) as stage:
            await self.app(scope, receive, respond)
