from dataclasses import replace
from factory.domain.workflow import WorkflowVersion
from factory.domain.errors import require, Rejected
from factory.domain.approvals import Approval
from datetime import timedelta


def trial(graph, model, cases, clock):
    wf = WorkflowVersion(graph, model)
    cfg = wf.validate()
    results = []
    if "overdue" in cfg:
        limit = cfg["overdue"]["days"]
        cases = [replace(cases[0], days=n, id=f"day-{n}") for n in (limit, limit + 1)]
    for case in cases:
        if "overdue" in cfg:
            expected = "internal_task" if case.days > limit else "SKIPPED"
        elif set(cfg["verify"]["required"]).issubset(case.documents):
            expected = "review_task"
        else:
            expected = "WAITING_APPROVAL" if case.contact else "internal_task"
        actual = wf.evaluate(case)
        executed = {"schedule", *actual.steps, "skip" if actual.state == "SKIPPED" else actual.state}
        results.append(
            dict(
                case_ref=case.id,
                expected=expected,
                actual=actual.state,
                steps=list(actual.steps),
                skipped=[k for k in cfg if k not in executed],
                missing=actual.missing,
            )
        )
    require(results, "NO_SAMPLE", 422)
    now = clock.now()
    item = Approval("maker", 1, "hash", "OPEN", now + timedelta(minutes=1))
    guards = []
    for actor, version, code in (("maker", 1, "SELF_APPROVAL"), ("checker", 2, "STALE_CASE")):
        try:
            item.decide(actor, replace(cases[0], version=version), now, "approve", "hash")
        except Rejected as e:
            guards.append(e.code == code)
    return {
        "cases": results,
        "passed": all(r["actual"] == r["expected"] for r in results) and guards == [True, True],
        "guards": guards,
        "digest": wf.fingerprint,
    }
