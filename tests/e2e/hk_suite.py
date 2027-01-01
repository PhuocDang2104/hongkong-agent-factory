"""Offline grading of a pinned QA bundle. No calls to Studio or model providers."""

import argparse
import csv
import hashlib
import io
import json
import os
import random
import stat
import sys
from collections import Counter, defaultdict
from pathlib import Path
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, JsonValue


Id = Annotated[str, Field(pattern=r"^[a-zA-Z0-9][a-zA-Z0-9_./:+-]{0,127}$")]
Digest = Annotated[str, Field(pattern=r"^[0-9a-f]{64}$")]
Positive = Annotated[int, Field(gt=0)]
Status = Literal["pass", "fail", "partial", "blocked", "not_run"]


class Schema(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)


class Artifact(Schema):
    file: str = Field(pattern=r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$")
    sha256: Digest


class Case(Schema):
    id: Id
    source: Artifact | None
    expected: Artifact | None
    seed: int | None = None
    split: Literal["fixed", "holdout"] = "fixed"
    generated: bool = False


class Archive(Schema):
    key: str
    value: str
    labels: dict[str, Status]


class Run(Schema):
    id: Id
    build: Id
    route: Id
    branch: Id
    mode: Literal["archive", "replay", "ui", "provider"]
    provider: Id | None = None
    model: Id | None = None
    data: Artifact
    archive: Archive | None = None
    selected: list[Id] | None = None


class Manifest(Schema):
    version: Literal[1]
    size: Positive
    judgeSha256: Digest
    cases: list[Case]
    runs: list[Run] = Field(min_length=1)


class Attempt(Schema):
    case: Id
    attempt: Positive
    evidence: Artifact


class Checks(Schema):
    original: JsonValue
    exact: JsonValue
    effects: JsonValue


class Observation(Schema):
    run: Id
    case: Id
    attempt: Positive
    sourceSha256: Digest
    provider: Id | None = None
    model: Id | None = None
    actual: Checks


def synthetic_rows(seed: int, split: Literal["fixed", "holdout"]) -> list[dict]:
    """Freeze generated inputs before collection. Expectations are authored separately."""
    rng = random.Random(f"{split}/{seed}")
    unit = rng.choice(["USD", "HKD", "VND"])
    rows = []
    for sign in (-1, 1, 0, None):
        row = {"id": rng.getrandbits(64), "name": f"item-{rng.randrange(2)}",
               "amount": sign * rng.randint(1, 10000) if sign is not None else None, "unit": unit}
        rows.append(row)
    rng.shuffle(rows)
    columns = list(rows[0])
    rng.shuffle(columns)
    return [{key: row[key] for key in columns} for row in rows]


class Invalid(ValueError):
    """Only static, non-sensitive messages may be shown by the CLI."""


def _unique(items):
    result = {}
    for key, value in items:
        if key in result:
            raise Invalid("duplicate JSON key")
        result[key] = value
    return result


def _json(data):
    return json.loads(data, object_pairs_hook=_unique)


def _read(path: Path, digest: str) -> bytes:
    with open(path, "rb", opener=lambda p, flags: os.open(p, flags | os.O_NOFOLLOW | os.O_NONBLOCK)) as f:
        info = os.fstat(f.fileno())
        if not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid() or info.st_mode & 0o077:
            raise Invalid("private owner-only file required")
        data = f.read()
    if hashlib.sha256(data).hexdigest() != digest:
        raise Invalid("file digest mismatch")
    return data


def load_suite(manifest: Path, sha256: str) -> Manifest:
    directory = manifest.parent
    if directory.resolve() != directory.absolute():
        raise Invalid("bundle path must not contain links or traversal")
    info = directory.stat()
    if info.st_uid != os.getuid() or info.st_mode & 0o077:
        raise Invalid("private bundle directory required")
    suite = Manifest.model_validate(_json(_read(manifest, sha256)))
    if suite.judgeSha256 != hashlib.sha256(Path(__file__).read_bytes()).hexdigest():
        raise Invalid("judge digest mismatch")
    if len(suite.cases) != suite.size or len({case.id for case in suite.cases}) != suite.size:
        raise Invalid("missing or duplicate case")
    if len({run.id for run in suite.runs}) != len(suite.runs):
        raise Invalid("duplicate run")
    return suite


def _archived(data: bytes, meta: Archive, ids: set[str], evidence: Artifact) -> dict:
    reader = csv.DictReader(io.StringIO(data.decode("utf-8-sig"), newline=""), strict=True)
    headers = reader.fieldnames or []
    if len(set(headers)) != len(headers) or not {meta.key, meta.value}.issubset(headers):
        raise Invalid("invalid archive columns")
    result = {}
    for row in reader:
        key = row[meta.key]
        status = meta.labels.get(row[meta.value])
        if key in result or status is None or None in row or None in row.values():
            raise Invalid("duplicate case or invalid archive row")
        # An archived case-level verdict proves no individual retry or exact cell count.
        result[key] = [] if status == "not_run" else [{
            "attempt": None, "status": status, "evidence": evidence.model_dump(),
            "scores": {"original": status, "exact": None, "effects": None},
        }]
    if result.keys() != ids:
        raise Invalid("archive case set mismatch")
    return result


def _canonical(value):
    return json.dumps(value, allow_nan=False, sort_keys=True, separators=(",", ":"))


def _measure(run: Run, data: bytes, cases: dict, targets: dict, read) -> dict:
    selected = list(cases) if run.selected is None else run.selected
    if not selected or len(set(selected)) != len(selected) or not set(selected) <= cases.keys():
        raise Invalid("invalid run selection")
    attempts = {key: [] for key in selected}
    for line in data.splitlines():
        row = Attempt.model_validate(_json(line))
        if row.case not in attempts or row.attempt != len(attempts[row.case]) + 1:
            raise Invalid("unexpected case, duplicate or out-of-order attempt")
        case = cases[row.case]
        if not case.source:
            raise Invalid("attempt without source")
        observed = Observation.model_validate(_json(read(row.evidence)))
        if (observed.case, observed.run, observed.attempt, observed.sourceSha256) != (
            row.case, run.id, row.attempt, case.source.sha256
        ):
            raise Invalid("observation identity mismatch")
        if (observed.model, observed.provider) != (run.model, run.provider):
            raise Invalid("model or provider mismatch")
        actual = observed.actual.model_dump()
        scores = {name: _canonical(value) == _canonical(actual[name])
                  for name, value in targets[row.case].items()}
        attempts[row.case].append({
            "attempt": row.attempt, "status": "pass" if all(scores.values()) else "fail",
            "scores": scores, "evidence": row.evidence.model_dump(),
        })
    for key, history in attempts.items():
        if not history:
            if cases[key].source:
                raise Invalid("missing attempt evidence")
            history.append({"attempt": None, "status": "blocked", "reason": "missing_source"})
    return attempts


def grade(case: Case, attempts: list[dict]) -> dict:
    """Summarize one case on one build. A successful retry never erases a failure."""
    statuses = {attempt["status"] for attempt in attempts}
    worst = next((s for s in ("fail", "blocked", "partial", "pass") if s in statuses), "not_run")
    result = {"case": case.id, "seed": case.seed, "split": case.split, "status": worst,
              "attempts": attempts}
    if attempts and "reason" in attempts[0]:
        result["reason"] = attempts[0]["reason"]
    return result


def reports(manifest: Path, pin: str, operation: str, key=None, seed=None):
    suite = load_suite(manifest, pin)
    cases = {case.id: case for case in suite.cases}
    if (key and key not in cases) or (seed is not None and (not key or cases[key].seed != seed)):
        raise Invalid("unknown case or seed mismatch")

    def read(ref: Artifact):
        return _read(manifest.parent / ref.file, ref.sha256)

    targets = {}
    for case in suite.cases:
        if bool(case.source) != bool(case.expected):
            raise Invalid("incomplete source and answer pair")
        if case.generated and (case.seed is None or not case.source):
            raise Invalid("generated case requires source and seed")
        if case.source:
            source = read(case.source)
            if not source:
                raise Invalid("empty source")
            if case.generated:
                # Keep row order and column order in this comparison.
                if json.dumps(_json(source)) != json.dumps(synthetic_rows(case.seed, case.split)):
                    raise Invalid("seed does not reproduce source")
            targets[case.id] = Checks.model_validate(_json(read(case.expected))).model_dump()

    # Only merge results observed under the same conditions. Preserve manifest order.
    ledgers = defaultdict(dict)
    rows = []
    for run in suite.runs:
        if (run.model is None) != (run.provider is None) or (run.mode == "provider" and not run.model):
            raise Invalid("provider and model pins required")
        data = read(run.data)
        if run.mode == "archive":
            if not run.archive or run.selected is not None:
                raise Invalid("archive requires full coverage and a label mapping")
            records = _archived(data, run.archive, set(cases), run.data)
        else:
            if run.archive:
                raise Invalid("cannot use archived verdicts for new attempts")
            records = _measure(run, data, cases, targets, read)
        context = {"manifestSha256": pin, "judgeSha256": suite.judgeSha256,
                   "run": run.id, "build": run.build, "route": run.route, "branch": run.branch,
                   "mode": run.mode, "model": run.model, "provider": run.provider}
        ledger = ledgers[run.mode, run.route, run.branch, run.provider, run.model]
        counts = Counter()
        changes = []
        for case in suite.cases:
            if key and key != case.id:
                continue
            info = {**context, "case": case.id, "seed": case.seed, "split": case.split,
                    "sourceSha256": case.source.sha256 if case.source else None,
                    "expectedSha256": case.expected.sha256 if case.expected else None}
            attempts = [{**info, **row} for row in records.get(case.id, [])]
            result = {**context, **grade(case, attempts)}
            previous = ledger.get(case.id)
            if operation == "check":
                rows.extend(attempts or [{**info, "status": "not_run", "attempt": None}])
            if not attempts and previous:
                ledger[case.id] = {**previous, "inherited": previous["status"] != "not_run"}
                continue
            if attempts:
                counts[result["status"]] += 1
                if previous and previous["status"] != result["status"]:
                    changes.append({"case": case.id, "before": previous["status"], "after": result["status"]})
            history = previous["history"] + previous["attempts"] if previous else []
            ledger[case.id] = {**result, "inherited": False, "history": history}
        if operation == "compare":
            rows.append({**context, "counts": counts, "notRun": len(ledger) - counts.total(),
                         "cumulative": Counter(r["status"] for r in ledger.values()), "changes": changes})
    if operation == "ledger":
        rows = [entry for ledger in ledgers.values() for entry in ledger.values()]
    return rows


def main(argv=None):
    parser = argparse.ArgumentParser(prog="qa-hk")
    parser.add_argument("operation", choices=("check", "compare", "ledger"))
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--sha256", required=True)
    parser.add_argument("--case")
    parser.add_argument("--seed", type=int)
    args = parser.parse_args(argv)
    try:
        rows = reports(args.manifest, args.sha256, args.operation, args.case, args.seed)
    except (OSError, ValueError, csv.Error) as error:
        reason = str(error) if isinstance(error, Invalid) else "invalid or unreadable evidence"
        print(f"qa-hk: {reason}", file=sys.stderr)
        return 2
    for row in rows:
        print(json.dumps(row, sort_keys=True))
    return 0


if __name__ == "__main__":
    sys.exit(main())
