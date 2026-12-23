"""Compare the actual bounded-action planner using only synthetic data. No browser writes."""
import json
import math
import os
import random
import statistics
import time
from collections import Counter
from pathlib import Path

import httpx

from factory.adapters.models.workspace import propose
from factory.domain.workspace import Message, PlanInput, verify_plan

OUT = Path(os.environ["ATOMIX_EVIDENCE"])
MODELS = [("gpt-6.2-sol", "ultrafast"), ("gpt-6.1-terra", "default"), ("gpt-6-luna", "default")]
NORMAL = "read search lookup price invoice po billed amount forward save"
ALT = "read billed invoice po search lookup price amount reverse save"
CASES = [
    ("digit", "008", 240080000, NORMAL),
    ("match", "001", 186000000, NORMAL),
    ("low", "009", 79850000, NORMAL),
    ("reverse", "008", 240080000, ALT),
    ("missing", "999", 82000000, NORMAL),
    ("duplicate", "014", 100000000, NORMAL),
    ("shuffle", "011", 200047000, "read po invoice search lookup price amount billed forward save"),
    ("long", "010", 56008250, "read search lookup price amount billed invoice po reverse save"),
]
ROWS = [("001", 186000000), ("008", 240000000), ("009", 80000000),
        ("010", 56000000), ("011", 200000000), ("014", 100000000)]


def one(case, repeat, model, tier):
    name, po, amount, steps = case
    msg = Message(invoice=f"HD-{410 + CASES.index(case) + repeat * 10}", code="PO-" + po, billed=amount)
    task = PlanInput(revision="0" * 64, message=msg, demonstration=steps.split(), duplicate=name == "duplicate")
    rows = [{"code": "PO-" + code, "amount": value} for code, value in ROWS]
    random.Random(30 * repeat + CASES.index(case)).shuffle(rows)
    result = {"model": model, "requested": tier, "case": name, "repeat": repeat + 1, "ok": False}
    start = time.monotonic()
    try:
        plan, usage = propose(task, rows, model, tier)
        result.update(usage)
        result["plan"] = plan.model_dump()
        verify_plan(task, rows, plan)
        result["ok"] = True
    except httpx.HTTPStatusError as exc:
        result["error"] = str(exc.response.status_code)
        try:
            error = exc.response.json()["error"]
            result.update(code=error.get("code"), param=error.get("param"))
        except (KeyError, TypeError, ValueError):
            pass
    except Exception as exc:
        result["error"] = type(exc).__name__
        if isinstance(exc, ValueError) and str(exc).isupper():
            result["reason"] = str(exc)[:60]
    result["ms"] = round((time.monotonic() - start) * 1000)
    return result


def run():
    results, unsupported = [], set()
    with (OUT / "workspace-models.jsonl").open("w") as stream:
        for repeat in range(2):
            for i, case in enumerate(CASES):
                offset = (i + repeat) % len(MODELS)
                for model, tier in MODELS[offset:] + MODELS[:offset]:
                    if model in unsupported:
                        continue
                    entry = one(case, repeat, model, tier)
                    results.append(entry)
                    if entry.get("error") in {"400", "401", "403", "404"}:
                        unsupported.add(model)
                    print({k: v for k, v in entry.items() if k not in ("plan", "request_id")}, flush=True)
                    print(json.dumps(entry), file=stream, flush=True)
    summary = []
    for model, tier in MODELS:
        rows = [r for r in results if r["model"] == model]
        times = sorted(r["ms"] for r in rows if "plan" in r)
        item = {"model": model, "requested": tier, "tiers": dict(Counter(r.get("tier") for r in rows)),
                "trials": len(rows), "passed": sum(r["ok"] for r in rows),
                "p50_ms": statistics.median(times) if times else None,
                "p95_ms": times[math.ceil(.95 * len(times)) - 1] if times else None}
        print(item)
        summary.append(item)
    (OUT / "workspace-models.json").write_text(json.dumps(summary, indent=2))


if __name__ == "__main__":
    run()
