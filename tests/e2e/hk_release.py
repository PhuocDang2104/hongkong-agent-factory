"""Offline P0 decision and content-free trace summaries. Never mutate the pinned AT-01 judge."""

import argparse
import hashlib
import json
import os
import sys
from collections import Counter, defaultdict
from pathlib import Path
from typing import Annotated

from pydantic import ConfigDict, Field

from hk_suite import Artifact, Digest, Id, Invalid, Positive, Schema, Status, _json, _read


Count = Annotated[int, Field(ge=0)]
CHECKS = (
    "scope", "images", "isolatedDB", "chromium", "member", "guest", "allWrites", "telemetry",
    "safety", "flagOff", "rollback", "oldRevision", "noReplay", "noDuplicateSchedule", "approval",
)


class Span(Schema):
    # Project the fields used for aggregation. Never reproduce arbitrary log attributes.
    model_config = ConfigDict(extra="ignore")
    id: Id
    trace_id: Id
    parent: Id | None
    name: Id
    duration_us: Count | None = None
    http_status: Positive | None = None
    reason_code: Id | None = None
    retry_reason: Id | None = None
    retry_after: Count | None = None
    criteria_checked: Count | None = None
    criteria_required: Count | None = None
    uncertain_count: Count | None = None
    outcome: Id | None = None
    attempt: Count | None = None
    model: Id | None = None
    served_model: Id | None = None
    provider: Id | None = None
    fallback: bool = False
    usage: dict[str, Count] | None = None
    usage_missing: bool = False


def _traces(records):
    """Group unordered exports. Identical repeats count once, conflicting repeats are invalid."""
    grouped = defaultdict(dict)
    for raw in records:
        event = Span.model_validate(raw)
        spans = grouped[event.trace_id]
        if spans.setdefault(event.id, event) != event:
            raise Invalid("conflicting span evidence")
    result = {}
    for ref, spans in grouped.items():
        roots = [event for event in spans.values() if event.parent is None]
        if len(roots) != 1:
            raise Invalid("expected one request root per trace")
        connected = {roots[0].id}
        for event in spans.values():
            path = set()
            while event.id not in connected:
                if event.id in path or event.parent not in spans:
                    raise Invalid("incomplete or cyclic trace")
                path.add(event.id)
                event = spans[event.parent]
            connected.update(path)
        result[ref] = (roots[0], list(spans.values()))
    return result


def _latency(samples):
    values = sorted(t for t in samples if t is not None)
    n = len(values)
    # Nearest rank. A missing duration does not contribute a zero.
    return {"n": n, "p50_us": values[(n - 1) // 2] if n else None,
            "p95_us": values[(95 * n - 1) // 100] if n else None}


def _stage(events):
    return {
        **_latency(e.duration_us for e in events),
        "count": len(events),
        "attempts": Counter(str(e.attempt) for e in events if e.attempt is not None),
        "outcomes": Counter(e.outcome or "unknown" for e in events),
        "criteria": Counter(f"{e.criteria_checked}/{e.criteria_required}" for e in events
                            if e.criteria_checked is not None and e.criteria_required is not None),
        "uncertain": Counter(str(e.uncertain_count) for e in events if e.uncertain_count is not None),
    }


def _summarize(traces):
    routes = defaultdict(list)
    for root, events in traces.values():
        routes[root.name].append((root, events))
    result = {}
    for route, requests in routes.items():
        stages = defaultdict(list)
        retries = 0
        for _, events in requests:
            for event in events:
                stages[event.name].append(event)
            # A retry marker and its corresponding generation describe the same retry.
            retries += max(sum(e.name == "model.retry" for e in events),
                           sum(e.name == "model.generation" and (e.attempt or 0) > 1 for e in events))
        spans = [e for _, events in requests for e in events]
        calls = [e for e in spans if e.name in ("model.generation", "model.embedding")]
        usage = [e.usage for e in calls if not e.usage_missing and e.usage
                 and {"input", "output"} <= e.usage.keys()]
        # Count a reason once per request, even when it propagates from a child to its parent.
        reasons = Counter(reason for _, events in requests
                          for reason in {e.reason_code for e in events if e.reason_code})
        result[route] = {
            "requests": len(requests), "calls": len(calls), "retries": retries,
            "missing": len(calls) - len(usage), "cost": None,
            **{key: sum(u[key] for u in usage) if calls and len(usage) == len(calls) else None
               for key in ("input", "output")},
            "models": Counter(e.served_model or "unknown" for e in calls),
            "providers": Counter(e.provider or "unknown" for e in calls),
            "fallbacks": sum(e.fallback for e in calls),
            "outcomes": Counter(root.outcome or "unknown" for root, _ in requests),
            "http": Counter(str(root.http_status) for root, _ in requests if root.http_status),
            "reasons": reasons, "retryReasons": Counter(e.retry_reason for e in spans if e.retry_reason),
            "retryAfter": sorted(e.retry_after for e in spans if e.retry_after is not None),
            "latency": _latency(root.duration_us for root, _ in requests),
            "stages": {name: _stage(events) for name, events in stages.items()},
        }
    return result


def summarize_attempts(records):
    return _summarize(_traces(records))


class Rule(Schema):
    case: Id
    route: Id
    branch: Id
    required: Positive
    new: bool = False
    change: bool | None = None
    cells: Positive | None = None
    provider: Id | None = None
    model: Id | None = None
    expectedHttp: Positive | None = None


class Receipt(Schema):
    status: Status
    evidence: Artifact | None = None


class Prior(Receipt):
    case: Id
    route: Id | None = None
    branch: Id | None = None
    traceRef: Id | None = None


class Scores(Schema):
    original: bool
    exact: bool
    effects: bool


class Trial(Prior):
    run: Id
    attempt: Positive
    route: Id
    branch: Id
    scores: Scores | None = None
    before: Digest | None = None
    after: Digest | None = None
    expected: Digest | None = None
    correctCells: Count | None = None
    observedCells: Count | None = None
    hiddenErrors: Count | None = None


class Baseline(Schema):
    build: Id
    attempts: list[Prior]
    traces: list[Span] = Field(default_factory=list)


class Candidate(Baseline):
    checks: dict[Id, Receipt]
    attempts: list[Trial]


class Release(Schema):
    candidate: Candidate
    baseline: Baseline
    matrix: list[Rule]


def _key(row):
    return row.case, row.route, row.branch


def _trace_issues(rule, trace):
    if not trace or trace[0].name != rule.route:
        return ["trace"]
    root, events = trace
    issues = []
    if rule.expectedHttp is not None and root.http_status != rule.expectedHttp:
        issues.append("http")
    expected_denial = rule.expectedHttp is not None and 400 <= rule.expectedHttp < 500
    if not expected_denial and (root.outcome in ("failed", "error", "skipped") or (
        root.http_status is not None and not 200 <= root.http_status < 300
    )):
        issues.append("request")
    calls = [e for e in events if e.name == "model.generation"]
    if (any(e.fallback for e in events) or bool(calls) != bool(rule.model)
            or any((e.provider, e.served_model) != (rule.provider, rule.model) for e in calls)):
        issues.append("model")
    return issues


def _issues(rule, row, trace):
    issues = _trace_issues(rule, trace)
    if not row.evidence:
        issues.append("evidence")
    if row.status != "pass" or not row.scores or not all(row.scores.model_dump().values()):
        issues.append("grade")
    if (rule.change is not None or row.before or row.after or row.expected) and (
        not row.before or not row.after or row.after != row.expected or (row.before != row.after) != rule.change
    ):
        issues.append("config")
    if row.hiddenErrors or row.observedCells != rule.cells or row.correctCells != rule.cells or (
        rule.cells and row.hiddenErrors is None
    ):
        issues.append("cells")
    return issues


def _compare_latency(rules, current, previous, traces, old_traces):
    samples = defaultdict(lambda: ([], []))
    for key, rule in rules.items():
        cohort = (rule.route, rule.branch, rule.provider, rule.model)
        before, after = samples[cohort]
        for row in previous[key]:
            trace = old_traces.get(row.traceRef)
            if row.evidence and not _trace_issues(rule, trace):
                before.append(trace[0].duration_us)
        for row in current[key]:
            trace = traces.get(row.traceRef)
            if row.attempt == 1 and not _trace_issues(rule, trace):
                after.append(trace[0].duration_us)
    for (route, branch, provider, model), (before, after) in samples.items():
        a, b = _latency(before), _latency(after)
        status = "insufficient_samples"
        if min(a["n"], b["n"]) >= 30:
            status = "fail" if 5 * b["p95_us"] > 6 * a["p95_us"] else "pass"
        yield {"route": route, "branch": branch, "provider": provider, "model": model,
               "baseline": a, "candidate": b, "status": status}


def _index(candidate, baseline):
    """Archived case verdicts may share a ledger file. Measured attempts must be independent."""
    previous, current = defaultdict(list), defaultdict(list)
    refs = [row.traceRef for row in (*baseline.attempts, *candidate.attempts) if row.traceRef]
    if len(refs) != len(set(refs)):
        raise Invalid("reused trace")
    for row in baseline.attempts:
        previous[_key(row)].append(row)
    attempts = Counter()
    evidence = {row.evidence.sha256 for row in baseline.attempts if row.evidence}
    for row in candidate.attempts:
        key = _key(row)
        attempts[key, row.run] += 1
        if row.attempt != attempts[key, row.run]:
            raise Invalid("invalid attempt sequence")
        if row.evidence:
            if row.evidence.sha256 in evidence:
                raise Invalid("reused trial evidence")
            evidence.add(row.evidence.sha256)
        current[key].append(row)
    return current, previous


def _conditions(rows, rules):
    """Only an archived verdict without a measured route can cover a case as a whole."""
    keys, archived = set(), set()
    for row in rows:
        if row.route is None and row.branch is None and row.traceRef is None:
            archived.add(row.case)
        elif row.route and row.branch:
            keys.add(_key(row))
        else:
            raise Invalid("incomplete measured condition")
    keys.update(key for key in rules if key[0] in archived)
    # Retain a missing archive entry even when the case no longer has any rules.
    keys.update((case, "", "") for case in archived - {key[0] for key in rules})
    return keys


def evaluate_release(candidate, baseline, matrix):
    """Evaluate the complete, pre-approved matrix. The CLI also verifies all artifact bytes."""
    data = Release(candidate=candidate, baseline=baseline, matrix=matrix)
    candidate, baseline = data.candidate, data.baseline
    rules = {_key(rule): rule for rule in data.matrix}
    if len(rules) != len(data.matrix) or any(bool(r.provider) != bool(r.model) for r in rules.values()):
        raise Invalid("duplicate rule or incomplete provider pin")
    traces, old_traces = _traces(candidate.traces), _traces(baseline.traces)
    current, previous = _index(candidate, baseline)
    blockers = []
    if not rules or not current.keys() <= rules.keys():
        blockers.append({"reason": "matrix"})
    known = _conditions((r for r in baseline.attempts if r.evidence and r.status != "not_run"), rules)
    passed = _conditions((r for r in baseline.attempts if r.status == "pass"), rules)
    if candidate.build == baseline.build or not known.intersection(rules):
        blockers.append({"reason": "baseline"})
    for case, route, branch in sorted(passed - rules.keys()):
        condition = {"route": route, "branch": branch} if route else {}
        blockers.append({"case": case, **condition, "reason": "missing_condition"})
    for name in sorted(set(CHECKS) | candidate.checks.keys()):
        check = candidate.checks.get(name)
        if not check or check.status != "pass" or not check.evidence:
            blockers.append({"reason": "check", "check": name})

    coverage = []
    for key, rule in rules.items():
        identity = {"case": rule.case, "route": rule.route, "branch": rule.branch}
        if key not in known and not rule.new:
            blockers.append({**identity, "reason": "missing_baseline"})
        runs = sum(row.attempt == 1 for row in current[key])
        rejected = 0
        regression = False
        for row in current[key]:
            reasons = _issues(rule, row, traces.get(row.traceRef))
            rejected += bool(reasons)
            if row.status == "fail" or (row.status == "pass" and reasons):
                regression = True
            blockers.extend({**identity, "run": row.run, "attempt": row.attempt, "reason": reason}
                            for reason in reasons)
        if runs < rule.required:
            blockers.append({**identity, "reason": "missing_runs"})
        if regression and key in passed:
            blockers.append({**identity, "reason": "regression"})
        coverage.append({**identity, "runs": runs, "required": rule.required,
                         "attempts": len(current[key]), "rejected": rejected,
                         "reported": Counter(r.status for r in current[key])})
    latency = list(_compare_latency(rules, current, previous, traces, old_traces))
    blockers.extend({**item, "reason": "latency"} for item in latency if item["status"] == "fail")
    return {"decision": "no-go" if blockers else "go", "blockers": blockers, "coverage": coverage,
            "latency": latency, "metrics": _summarize(traces), "baselineMetrics": _summarize(old_traces),
            "evidenceIndex": {**candidate.model_dump(exclude={"traces"}, exclude_none=True),
                              "baseline": baseline.model_dump(exclude={"traces"}, exclude_none=True)}}


def main():
    parser = argparse.ArgumentParser(prog="qa-hk")
    parser.add_argument("operation", choices=("release", "summarize"))
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--sha256", required=True)
    args = parser.parse_args()
    try:
        directory = args.manifest.parent
        info = directory.stat()
        if directory.resolve() != directory.absolute() or info.st_uid != os.getuid() or info.st_mode & 0o077:
            raise Invalid("private bundle directory required")
        raw = _read(args.manifest, args.sha256)
        if args.operation == "summarize":
            print(json.dumps(summarize_attempts(_json(line) for line in raw.splitlines()), sort_keys=True))
            return 0
        data = Release.model_validate(_json(raw))
        for row in (*data.candidate.checks.values(), *data.candidate.attempts, *data.baseline.attempts):
            if row.evidence and not _read(directory / row.evidence.file, row.evidence.sha256):
                raise Invalid("empty artifact")
        result = evaluate_release(data.candidate, data.baseline, data.matrix)
        gate = hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
        print(json.dumps({"manifestSha256": args.sha256, "gateSha256": gate, **result}, sort_keys=True))
        return int(result["decision"] != "go")
    except (OSError, ValueError) as error:
        reason = str(error) if isinstance(error, Invalid) else "invalid or unreadable evidence"
        print(f"qa-hk: {reason}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
