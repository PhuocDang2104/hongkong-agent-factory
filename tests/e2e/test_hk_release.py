"""Synthetic QA evidence only. The pre-release checks do not contact a provider."""

import json
import subprocess

import pytest

from test_hk_suite import ROOT, save


def request(i, duration=100, **extra):
    return {"name": "studio.assist", "id": f"span{i}", "trace_id": f"trace{i}", "parent": None,
            "duration_us": duration, "http_status": 200, **extra}


def qualification(root, count=1):
    """One synthetic matrix condition with separate traces and receipts per run."""
    route = {"route": "studio.assist", "branch": "trial"}
    checks = {key: {"status": "pass", "evidence": save(root, f"{key}.json", {"check": key})}
              for key in ("scope", "images", "isolatedDB", "chromium", "member", "guest", "allWrites",
                          "telemetry", "safety", "flagOff", "rollback", "oldRevision", "noReplay",
                          "noDuplicateSchedule", "approval")}
    candidate = {"build": "candidate", "checks": checks, "traces": [], "attempts": []}
    baseline = {"build": "previous", "traces": [], "attempts": []}
    for i in range(count):
        for build in (candidate, baseline):
            key = build["build"] + str(i)
            event = request(key)
            build["traces"].append(event)
            row = {**route, "case": "edit", "status": "pass", "traceRef": event["trace_id"],
                   "evidence": save(root, f"{key}.json", {"sample": key})}
            if build is candidate:
                row.update(run=key, attempt=1, scores={"original": True, "exact": True, "effects": True},
                           before="1" * 64, after="2" * 64, expected="2" * 64,
                           correctCells=7, observedCells=7, hiddenErrors=0)
            build["attempts"].append(row)
    return {"candidate": candidate, "baseline": baseline,
            "matrix": [{**route, "case": "edit", "change": True, "cells": 7, "required": count}]}


def test_release_rejects_false_green(tmp_path):
    from hk_release import evaluate_release

    payload = qualification(tmp_path, 2)
    build = payload["candidate"]
    noop, loss = build["attempts"]
    noop["after"] = noop["before"]
    build["traces"].append(request("retry"))
    build["attempts"].append({**loss, "attempt": 2, "traceRef": "traceretry",
                              "evidence": save(tmp_path, "retry.json", {"retry": 2})})
    loss.update(correctCells=6, observedCells=6, hiddenErrors=1)
    result = evaluate_release(**payload)
    assert result["decision"] == "no-go"
    assert {"config", "cells", "regression"} <= {r["reason"] for r in result["blockers"]}
    assert len(result["evidenceIndex"]["attempts"]) == 3


def test_no_usage_is_unknown_not_zero():
    from hk_release import summarize_attempts

    first = {"id": "m", "name": "model.generation", "parent": "span1", "trace_id": "trace1",
             "attempt": 1, "duration_us": 15, "usage": {"input": 8, "output": 1}, "outcome": "error",
             "model": "demo", "served_model": "demo", "provider": "lab", "reason_code": "invalid_output"}
    retry = {**first, "id": "retry", "name": "model.retry", "retry_reason": "format"}
    second = {**first, "id": "m2", "attempt": 2, "outcome": "ok"}
    second.pop("usage")
    second.pop("reason_code")
    records = [first, first, retry, second, request(1, outcome="ok", payload="private-content"),
               request(2, name="studio.report"), request(3, http_status=429, outcome="error",
                                                         reason_code="SessionBusy", retry_after=37)]
    summary = summarize_attempts(records)
    assert "private-content" not in json.dumps(summary)
    assert summary["studio.report"]["calls"] == 0 and summary["studio.report"]["input"] is None
    route = summary["studio.assist"]
    assert (route["requests"], route["calls"], route["retries"], route["missing"]) == (2, 2, 1, 1)
    assert route["input"] is route["output"] is route["cost"] is None
    assert route["outcomes"] == {"ok": 1, "error": 1}
    assert route["reasons"] == {"invalid_output": 1, "SessionBusy": 1}
    assert route["retryAfter"] == [37] and route["latency"]["n"] == 2
    assert route["stages"]["model.generation"]["n"] == 2
    assert route["stages"]["model.generation"]["attempts"] == {"1": 1, "2": 1}
    second["usage"] = {"input": 2, "output": 9}
    measured = summarize_attempts(records)["studio.assist"]
    assert (measured["input"], measured["output"], measured["missing"]) == (10, 10, 0)


def test_cli_checks_pinned_artifacts_and_keeps_no_go_distinct_from_bad_data(tmp_path):
    payload = qualification(tmp_path)
    manifest = tmp_path / "release.json"

    def invoke():
        pin = save(tmp_path, manifest.name, payload)
        return subprocess.run(["sh", "scripts/qa-hk", "release", "--manifest", str(manifest),
                               "--sha256", pin["sha256"]], cwd=ROOT, text=True, capture_output=True)

    assert invoke().returncode == 0
    payload["candidate"]["checks"].pop("rollback")
    rejected = invoke()
    assert rejected.returncode == 1 and json.loads(rejected.stdout)["decision"] == "no-go"
    save(tmp_path, "candidate0.json", {"data": "private-content"})
    invalid = invoke()
    assert invalid.returncode == 2 and not invalid.stdout and "private-content" not in invalid.stderr


@pytest.mark.parametrize("n,us,verdict", [(29, 500, "insufficient_samples"), (30, 120, "pass"),
                                          (30, 121, "fail")])
def test_p95_uses_independent_comparable_requests(tmp_path, n, us, verdict):
    from hk_release import evaluate_release

    payload = qualification(tmp_path, n)
    payload["candidate"]["traces"][-2]["duration_us"] = us
    payload["candidate"]["traces"][-1]["duration_us"] = 10000
    result = evaluate_release(**payload)
    assert result["decision"] == ("no-go" if verdict == "fail" else "go")
    comparison, = result["latency"]
    assert comparison["status"] == verdict
    assert comparison["candidate"]["n"] == comparison["baseline"]["n"] == n
    assert comparison["candidate"]["p95_us"] == us


@pytest.mark.parametrize("missing", ["safety", "attempts", "traces", "baseline", "matrix",
                                     "scores", "evidence", "hiddenErrors", "approval"])
def test_release_never_credits_missing_evidence(tmp_path, missing):
    from hk_release import evaluate_release

    payload = qualification(tmp_path)
    build = payload["candidate"]
    if missing == "matrix":
        payload["matrix"].clear()
    elif missing == "baseline":
        payload["baseline"]["attempts"].clear()
    elif missing in build:
        build[missing].clear()
    elif missing in build["checks"]:
        build["checks"].pop(missing)
    else:
        build["attempts"][0].pop(missing)
    result = evaluate_release(**payload)
    assert result["decision"] == "no-go" and result["blockers"]


def test_retry_does_not_satisfy_independent_runs_or_regrade_a_failure(tmp_path):
    from hk_release import evaluate_release

    payload = qualification(tmp_path, 2)
    first, retry = payload["candidate"]["attempts"]
    first["scores"]["effects"] = False
    retry.update(run=first["run"], attempt=2)
    result = evaluate_release(**payload)
    assert result["decision"] == "no-go"
    assert result["coverage"][0]["runs"] == 1
    assert {"grade", "missing_runs"} <= {b["reason"] for b in result["blockers"]}
    for status in ("blocked", "partial", "not_run"):
        payload = qualification(tmp_path)
        payload["candidate"]["attempts"][0]["status"] = status
        assert evaluate_release(**payload)["decision"] == "no-go"


@pytest.mark.parametrize("tamper", ["traceRef", "evidence", "gap", "duplicate_rule"])
def test_reject_ambiguous_trial_identity(tmp_path, tamper):
    from hk_release import Invalid, evaluate_release

    payload = qualification(tmp_path, 2)
    first, second = payload["candidate"]["attempts"]
    if tamper == "gap":
        second["attempt"] = 2
    elif tamper == "duplicate_rule":
        payload["matrix"].extend(payload["matrix"])
    else:
        second[tamper] = first[tamper]
    with pytest.raises(Invalid):
        evaluate_release(**payload)


def test_expected_denial_must_leave_config_unchanged(tmp_path):
    from hk_release import evaluate_release

    payload = qualification(tmp_path)
    trial = payload["candidate"]["attempts"][0]
    payload["candidate"]["traces"][0].update(http_status=409, outcome="error")
    payload["matrix"][0].update(change=False, expectedHttp=409)
    assert evaluate_release(**payload)["decision"] == "no-go"
    trial["after"] = trial["expected"] = trial["before"]
    assert evaluate_release(**payload)["decision"] == "go"
    payload["candidate"]["traces"][0]["http_status"] = 200
    assert evaluate_release(**payload)["decision"] == "no-go"


def test_no_silent_drop_of_prior_pass_or_relabeling_an_unrun_case(tmp_path):
    from hk_release import evaluate_release

    payload = qualification(tmp_path)
    previous = payload["baseline"]["attempts"]
    previous.append({"case": "other", "status": "pass", "evidence": previous[0]["evidence"]})
    payload["candidate"]["attempts"].clear()
    result = evaluate_release(**payload)
    reasons = {b["reason"] for b in result["blockers"]}
    assert {"missing_condition", "missing_runs"} <= reasons
    assert "regression" not in reasons


@pytest.mark.parametrize("change", [{"branch": "native"}, {"route": "studio.report"}])
def test_measured_pass_requires_its_own_route_and_branch(tmp_path, change):
    from hk_release import evaluate_release

    payload = qualification(tmp_path, 2)
    previous = payload["baseline"]["attempts"]
    previous[1].update(change)
    result = evaluate_release(**payload)
    assert result["decision"] == "no-go"
    assert {"case": "edit", "branch": "trial", "route": "studio.assist", **change,
            "reason": "missing_condition"} in result["blockers"]
    previous[0]["status"] = "not_run"
    payload["candidate"]["attempts"][0]["status"] = "fail"
    reasons = {b["reason"] for b in evaluate_release(**payload)["blockers"]}
    assert "missing_baseline" in reasons and "regression" not in reasons


def test_archived_case_without_route_can_be_matched_and_regress(tmp_path):
    from hk_release import evaluate_release

    payload = qualification(tmp_path)
    previous, = payload["baseline"]["attempts"]
    for key in ("route", "branch", "traceRef"):
        previous.pop(key)
    assert evaluate_release(**payload)["decision"] == "go"
    payload["candidate"]["attempts"][0]["status"] = "fail"
    assert "regression" in {b["reason"] for b in evaluate_release(**payload)["blockers"]}


def test_model_pin_requires_actual_model_and_provider_for_every_call(tmp_path):
    from hk_release import evaluate_release

    payload = qualification(tmp_path)
    payload["matrix"][0].update(provider="lab", model="demo")
    root, = payload["candidate"]["traces"]
    call = {"name": "model.generation", "parent": root["id"], "trace_id": root["trace_id"], "id": "call",
            "model": "demo", "provider": "lab", "served_model": "demo"}
    payload["candidate"]["traces"].append(call)
    assert evaluate_release(**payload)["decision"] == "go"
    for fields in ({"fallback": True}, {"provider": "other"}, {"served_model": "other"},
                   {"served_model": None}):
        payload["candidate"]["traces"][-1] = {**call, **fields}
        result = evaluate_release(**payload)
        assert result["decision"] == "no-go" and "model" in {b["reason"] for b in result["blockers"]}


def test_latency_excludes_unlinked_different_branch_and_unknown_samples(tmp_path):
    from hk_release import evaluate_release

    payload = qualification(tmp_path, 30)
    payload["baseline"]["attempts"][0]["branch"] = "other"
    payload["candidate"]["traces"].extend([request("unlinked"), request("unlinked")])
    payload["candidate"]["traces"][0].pop("duration_us")
    result = evaluate_release(**payload)
    comparison, = result["latency"]
    assert comparison["baseline"]["n"] == comparison["candidate"]["n"] == 29
    assert comparison["status"] == "insufficient_samples"
    assert result["metrics"]["studio.assist"]["requests"] == 31


def test_conflicting_span_replay_or_missing_parents_are_not_new_requests():
    from hk_release import Invalid, summarize_attempts

    root = request(1)
    child = {"id": "inner", "name": "model.generation", "trace_id": root["trace_id"], "parent": root["id"]}
    for bad in ([child], [root, {**root, "duration_us": 999}], [root, {**child, "parent": "inner"}]):
        with pytest.raises(Invalid):
            summarize_attempts(bad)


def test_cli_summarizes_pinned_jsonl_without_echoing_identifiers(tmp_path):
    records = [request("anonymous", payload="private-content"), request(1, duration=None)]
    artifact = save(tmp_path, "trace.jsonl", "\n".join(json.dumps(row) for row in records))
    command = ["sh", "scripts/qa-hk", "summarize", "--manifest", str(tmp_path / "trace.jsonl"),
               "--sha256", artifact["sha256"]]
    result = subprocess.run(command, cwd=ROOT, text=True, capture_output=True)
    assert result.returncode == 0 and "private-content" not in result.stdout and "anonymous" not in result.stdout
    assert json.loads(result.stdout)["studio.assist"]["latency"]["n"] == 1
    save(tmp_path, "trace.jsonl", "{}")
    invalid = subprocess.run(command, cwd=ROOT, text=True, capture_output=True)
    assert invalid.returncode == 2 and not invalid.stdout
