"""Verify aggregate attempt reporting and isolation from request data."""
import json

from fastapi import FastAPI, Response
from fastapi.testclient import TestClient

from factory.adapters.studio_telemetry import StudioTelemetry, summarize_attempts
from factory.application import telemetry


def test_no_usage_is_unknown_not_zero():
    attempts = [
        {"name": "model.generation", "id": "a", "model": "mock", "usage": {"input": 5, "output": 1}},
        {"name": "model.generation", "id": "a", "model": "mock", "usage": {"input": 5, "output": 1}},
        {"name": "model.generation", "id": "b", "model": "mock", "attempt": 2},
        {"name": "model.retry", "id": "c", "model": "mock", "usage": {"input": 100, "output": 100}},
    ]
    assert summarize_attempts(attempts) == {"calls": 2, "missing": 1, "input": None, "output": None}
    assert summarize_attempts(attempts[:2]) == {"calls": 1, "missing": 0, "input": 5, "output": 1}


def test_no_client_content_or_cookie_in_stage():
    events = []
    app = FastAPI()
    app.add_middleware(StudioTelemetry, emit=events.append)

    @app.post("/api/v1/studio/report")
    def run():
        with telemetry.observe("model.generation", "generation", model="unknown@example.com",
                               provider="openrouter", attempt=2, fallback=True, payload={"raw": "private"}) as event:
            event.update(usage={"input": 8, "output": 3, "private": "secret"},
                         payload={"account": "secret"}, reason_code="private")
        return Response(status_code=409)

    result = TestClient(app).post("/api/v1/studio/report?claim=private", headers={"cookie": "test=private"})
    assert result.status_code == 409
    assert len(events) == 2
    model, report = events
    assert model["trace_id"] == report["trace_id"] == result.headers["x-atoms-trace-id"]
    assert report["http_status"] == 409 and model["attempt"] == 2
    assert model["fallback"] is True and model["usage"] == {"input": 8, "output": 3}
    assert report["duration_us"] >= 0 and model["parent"] == report["id"]
    assert not any(word in json.dumps(events) for word in ("secret", "private", "unknown@example.com"))
    assert telemetry.trace_id() is None


def test_export_failure_does_not_repeat_effects():
    app = FastAPI()
    called = []
    def broken(_):
        raise RuntimeError("no exporter")
    app.add_middleware(StudioTelemetry, emit=broken)

    @app.put("/api/v1/studio/workspace")
    def commit():
        called.append(1)
        return {"version": 42}

    assert TestClient(app).put("/api/v1/studio/workspace").json() == {"version": 42}
    assert called == [1]


def test_throttled_stage_preserves_retry_window_and_exact_cause():
    from factory.application.ports.planning_errors import SessionBusy, CapacityBusy, HourlyLimit
    for error in (SessionBusy, CapacityBusy, HourlyLimit):
        events = []
        try:
            with telemetry.root(StudioTelemetry(None, events.append), "studio.assist", "", allow_io=False):
                raise error(37)
        except error:
            pass
        else:
            raise AssertionError("telemetry swallowed quota error")
        assert events[0]["reason_code"] == error.__name__
        assert events[0]["retry_after"] == 37
        assert events[0]["outcome"] == "error"
