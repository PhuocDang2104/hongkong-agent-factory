"""Use the same bundled Studio evaluator as the Factory precheck, with raw synthetic entries."""
import json
from time import monotonic

import pytest

from factory.adapters.studio_evaluator import evaluate_studio
from factory.application.ports.studio import Graph, Receipt
from factory.application.services.business_checks import BusinessChecks
from factory.application.services.skill_registry import ROW_BOUNDARIES
from factory.application.services.studio_dag import compile_plan
from factory.domain.manual_register import bind_register, valid_entries


def criteria(**changes):
    return dict(source="register_rows", key="Parcel", scope="all", predicate="", missing="separate",
                duplicates="keep", evidence=["goal"], unit="kg", approvals=0, forbidden=["send"],
                rules=[dict(id="heavy", left="Mass", op=">=", right="12.5")],
                outputs=["Parcel", "Mass", "Owner", "heavy"]) | changes


def prepare(requirements, controls=None, boundaries=ROW_BOUNDARIES):
    class Author:
        def criteria(self, scope, deadline):
            return requirements

        def __call__(self, *args):
            pytest.fail("A precomputed line cannot witness a numeric comparison")

    checks = BusinessChecks(Author(), evaluate_studio, mode="1")
    request = {"brief": "Manual parcel register, flag mass at least 12.5 kg", "language": "en",
               "controls": controls or [{"op": ">=", "value": "12.5"}]}
    capabilities = dict(skills=dict(sources={}, modes=["register"], row_boundaries=boundaries), meanings={}, joins=[])
    return checks.prepare(request, {"edition": 1, "evidence": {}}, capabilities, monotonic()+15, None)


@pytest.mark.parametrize("filtered", [True, False])
def test_manual_register_proves_identity_boundaries_missing_duplicates_and_filter(filtered):
    req = criteria(scope="where", predicate="heavy", outputs=["Parcel", "Mass", "Owner"]) if filtered else criteria()
    pin = prepare(req)["verification"]
    program = pin["register"]
    assert program["fields"] == [{"name": "Parcel", "type": "text"}, {"name": "Mass", "type": "number"},
                                 {"name": "Owner", "type": "text"}]
    first, changed, reordered = pin["cases"]
    raw = [json.loads(r) for r in first["inputs"]]
    assert raw[1][:-1] == raw[3][:-1] and raw[1][-1] != raw[3][-1]
    assert reordered["inputs"] == first["inputs"][::-1]
    assert [r[1] for r in raw] == ["11.5", "12.5", "13.5", "12.5", ""]
    assert [json.loads(r)[1] for r in changed["inputs"]] == ["13.5", "12.5", "11.5", "12.5", ""]
    assert first["expected"]["exceptions"][0]["missing"] == ["Mass"]
    assert len(first["expected"]["rows"]) == (3 if filtered else 4)
    if not filtered:
        assert [r["heavy"] for r in first["expected"]["rows"]] == [0, 1, 1, 1]
    steps = [dict(id=s, skill=s, label="", parents=["operation"] if i else [], parameter="", rules=[])
             for i, s in enumerate(["operation", "output"])]
    compiled = compile_plan(steps, {"available_skills": {"operation": "", "output": ""}, "library": {}})
    plan = {"spec": {"layout": "Table", "fields": program["fields"]}}
    bind_register(plan, compiled, pin)
    Graph.model_validate(compiled["graph"])
    Receipt.model_validate(dict(at=1, version=2, trigger="Canvas", action="report", summary="", lines=[],
                                next="", sheet=first["expected"]))
    state = dict(request={}, candidate=plan, verification=pin, attempt=1, deadline=monotonic()+15)
    checks = BusinessChecks(None, evaluate_studio, mode="1")
    examples, failure = checks.verify(state, compiled, {}, None)
    assert not failure and examples["kind"] == "register_rows" and examples["count"] == 3
    compiled["graph"]["nodes"][0]["data"]["register"]["rules"][0]["op"] = ">"
    assert checks.verify(state, compiled, {}, None)[1]
    with pytest.raises(ValueError, match="confirmed register fields"):
        bind_register({"spec": {"layout": "Table", "fields": program["fields"][::-1]}}, compiled, pin)


@pytest.mark.parametrize("change", [
    {"source": "lines"}, {"source": "report_rows"}, {"rules": [], "outputs": []},
    {"approvals": 1}, {"rules": [{"id": "heavy", "left": "Mass", "op": ">", "right": "12.5"}]},
    {"rules": [{"id": "heavy", "left": "Mass", "op": ">=", "right": "9"}]},
    {"rules": [{"id": "heavy", "left": "Mass", "op": ">=", "right": "$Owner"}]},
])
def test_unsupported_register_or_unconfirmed_threshold_blocks_before_plan(change):
    rejection = prepare(criteria(**change))
    assert rejection["result"]["reasonCode"] == "unsupported" and "verification" not in rejection


def test_summary_only_runtime_does_not_receive_a_row_task():
    result = prepare(criteria(), boundaries={"register_rows": {"default": "summary"}})
    assert result["result"]["reasonCode"] == "unsupported"


def test_hosted_form_accepts_identity_only_on_typed_revisions_and_rejects_bad_cells():
    pin = prepare(criteria())["verification"]
    program = pin["register"]
    revision = {"spec": {"layout": "Table", "fields": program["fields"]}}
    graph = {"nodes": [{"data": {"skill": "operation", "register": program}}]}
    typed = revision | {"factory": {"graph": graph}}
    raw = [json.loads(r) for r in pin["cases"][0]["inputs"]]
    cells = [row[:-1] for row in raw]
    assert valid_entries(revision, cells) and not valid_entries(revision, raw)
    assert valid_entries(typed, raw) and not valid_entries(typed, cells)
    assert not valid_entries(typed, [*raw, raw[0]])
    assert not valid_entries(typed, [cells[0] + ["bad-id"]])
    assert not valid_entries(typed, [["Parcel", "NaN", "Sample", raw[0][-1]]])


@pytest.mark.parametrize("anchor,partition,usable", [
    ("downstream_action", "*", True), ("trigger", "*", False), ("delivery", "region=west", False),
])
def test_numeric_start_condition_is_proven_by_visible_flag_only(anchor, partition, usable):
    from types import SimpleNamespace
    from factory.application.services.business_checks import register_controls

    bound = SimpleNamespace(op="set", subject="duration", domain="integer", unit="business_day",
                            currency="", value=13, scope=SimpleNamespace(anchor=anchor, condition=partition,
                                                                        field="startAge"))
    controls = register_controls(SimpleNamespace(resolved=[bound]))
    req = criteria(unit="business_day", rules=[dict(id="late", left="Age", op=">=", right="13")],
                   outputs=["Parcel", "Age", "Owner", "late"])
    decision = prepare(req, controls)
    assert ("verification" in decision) is usable
    if usable:
        assert decision["verification"]["register"]["rules"] == req["rules"]
    for update in [dict(rules=[]), dict(scope="where", predicate="late", outputs=req["outputs"][:-1]),
                   dict(rules=[dict(id="late", left="Age", op=">=", right="14")])]:
        assert prepare(req | update, controls)["result"]["reasonCode"] == "unsupported"


def test_compared_input_can_reach_missing_row_review_and_stored_revision():
    from factory.domain.manual_register import register_form

    pin = prepare(criteria())["verification"]
    fields = [dict(f, required=True) for f in pin["register"]["fields"]]
    proposed = {"spec": {"layout": "Table", "fields": fields}}
    plan = register_form(proposed, pin)
    assert [col["required"] for col in plan["spec"]["fields"]] == [True, False, True]
    assert all(f["required"] for f in fields)
    assert register_form(proposed, None) is proposed
    assert register_form(proposed, {"register": pin["register"],
                                    "requirements": {"missing": "reject"}}) is proposed
    steps = [dict(id=s, skill=s, label="", parents=["operation"] if i else [], parameter="", rules=[])
             for i, s in enumerate(["operation", "output"])]
    compiled = compile_plan(steps, {"available_skills": {"operation": "", "output": ""}, "library": {}})
    with pytest.raises(ValueError, match="missing operands"):
        bind_register(proposed, compiled, pin)
    bind_register(plan, compiled, pin)
    for case in pin["cases"]:
        assert valid_entries(plan | {"factory": compiled}, [json.loads(raw) for raw in case["inputs"]])
