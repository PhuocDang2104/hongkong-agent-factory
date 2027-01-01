"""Requirements dictate the oracle, including scope, not the proposed implementation."""
import pytest

from factory.domain.verification_contract import build_contract, freeze_suite


def policy():
    return {"edition": "sample-3", "evidence": {"policy.B": "Retain all groups where available."}}


def decision(mode="all"):
    return dict(source="observations", key="label", scope=mode, missing="separate", duplicates="keep",
                evidence=["goal", "policy.B"], unit="items", approvals=0, forbidden=["publish"],
                rules=[{"id": "dz", "left": "reported", "op": "-", "right": "$expected"},
                       {"id": "flag", "left": "dz", "op": "!=", "right": "0"}],
                outputs=["label", "dz", "flag"], predicate="flag" if mode == "where" else "")


SCHEMA = {"label": "text", "reported": "number", "expected": "number"}


def test_filter_requires_its_inputs_even_when_its_flag_is_not_exported():
    from factory.domain.verification_contract import reference
    spec = decision("where") | dict(
        rules=[dict(id="large", left="reported", op=">=", right="16"),
               dict(id="small", left="expected", op="<", right="8"),
               dict(id="match", left="large", op="and", right="$small")],
        predicate="match", outputs=["label"])
    contract = build_contract(spec, SCHEMA, policy())
    example = reference(contract, [
        dict(label="A", reported=15, expected=7), dict(label="B", reported=16, expected=7),
        dict(label="C", reported=None, expected=7), dict(label="D", reported=20, expected=""),
    ])
    assert example.expected == [{"label": "B"}]
    assert example.exceptions == [2, 3]


def test_preserve_all_is_distinct_from_exceptions_only():
    full = build_contract(decision(), SCHEMA, policy())
    only = build_contract(decision("where"), SCHEMA, policy())
    assert full.digest != only.digest
    reordered = build_contract(decision(), dict(reversed(SCHEMA.items())), policy())
    assert reordered.digest == full.digest
    assert full.digest != build_contract(decision(), SCHEMA, policy() | {"edition": "sample-4"}).digest
    suite = freeze_suite(full, 91)
    assert freeze_suite(reordered, 91) == suite and freeze_suite(full, 92).digest != suite.digest
    assert len(suite.cases) >= 2
    outputs = [r for c in suite.cases for r in c.expected]
    assert all(r["flag"] == int(r["dz"] != 0) for r in outputs)
    assert any(r["dz"] < 0 for r in outputs) and any(r["dz"] > 0 for r in outputs)
    assert any(r["dz"] == 0 for r in outputs)
    assert any(c.exceptions for c in suite.cases)
    assert any(len({r["label"] for r in c.inputs}) < len(c.inputs) for c in suite.cases)
    assert all(r["flag"] for c in freeze_suite(only, 91).cases for r in c.expected)


def test_exact_boundary_and_unverified_sources():
    d = decision() | dict(rules=[dict(id="excess", left="expected", op=">", right="21")],
                          outputs=["label", "excess"])
    cases = freeze_suite(build_contract(d, SCHEMA, policy()), 12).cases
    by_value = {r["expected"]: row["excess"] for c in cases for r, row in
                zip([v for i, v in enumerate(c.inputs) if i not in c.exceptions], c.expected, strict=True)}
    assert by_value[20] == by_value[21] == 0 and by_value[22] == 1
    with pytest.raises(ValueError):
        build_contract(d | {"evidence": ["policy.guessed"]}, SCHEMA, policy())
    with pytest.raises(ValueError):
        build_contract(d | {"outputs": ["missing"]}, SCHEMA, policy())
    with pytest.raises(ValueError):
        build_contract(d | {"rules": [dict(id="excess", left="expected", op="exec", right="21")]}, SCHEMA, policy())


def test_gather_binds_goal_and_version_before_planning_and_reuses_only_same_proof():
    from factory.application.services.business_checks import BusinessChecks
    from factory.application.services.verification_runner import pinned_suite

    class Author:
        calls = 0

        def criteria(self, context, deadline):
            self.calls += 1
            assert not {"candidate", "steps", "examples", "rows"} & context.keys()
            return decision()

    checks = BusinessChecks(Author(), None, mode="1")
    caps = {"skills": {"sources": {"observations": SCHEMA}}, "joins": [], "meanings": {}}
    request = {"brief": "Keep all groups and compute differences."}
    v = checks.prepare(request, policy(), caps, 200, None)["verification"]
    assert pinned_suite(v)[1].digest == v["suite_digest"]
    assert v["summary"]["scope"] == "all"
    pin = {"_verification": v}
    assert checks.prepare(request, policy(), caps, 200, pin)["verification"] == v
    assert checks.author.calls == 1
    changed = request | {"brief": "Keep differences only."}
    assert checks.prepare(changed, policy(), caps, 200, pin)["result"]["issue"] == "business_check"
    failure = checks.prepare(changed, policy(), caps, 200, pin)["result"]
    assert failure["reasonCode"] == "unverified_criteria" and "criteria" in failure["clarify"]
    checks.mode = "shadow"
    assert checks.prepare(request, policy(), caps, 200, None) == {}
    assert checks.author.calls == 2


def test_short_related_field_requires_a_unique_binding():
    choices = decision() | {"outputs": ["label", "owner", "flag"]}
    fields = SCHEMA | {"office.owner": "text"}
    assert build_contract(choices, fields, policy()).requirements.outputs == ["label", "office.owner", "flag"]
    with pytest.raises(ValueError):
        build_contract(choices, fields | {"region.owner": "text"}, policy())


def test_threshold_on_a_difference_requires_closed_boundary_probes():
    d = decision()
    d["rules"][-1].update(op=">", right="250")
    suite = freeze_suite(build_contract(d, SCHEMA, policy()), 9)
    values = {row["dz"]: row["flag"] for case in suite.cases for row in case.expected}
    assert [values.get(i) for i in [249, 250, 251]] == [0, 0, 1]


def test_bind_newly_assessed_decisions_on_same_selected_offer_once():
    from factory.application.services.business_checks import BusinessChecks
    from factory.application.services.verification_runner import pinned_suite

    class Author:
        def criteria(self, context, deadline):
            return decision()

    service = BusinessChecks(Author(), None, mode="1")
    caps = {"skills": {"sources": {"observations": SCHEMA}}, "joins": [], "meanings": {}}
    request = {"brief": "Display both matching and different rows."}
    frozen = service.prepare(request, policy(), caps, 100, None)["verification"]
    bound = request | {"intent": {"decisions": {"logic": {"detail": "all"}}}}
    selected = service.prepare(bound, policy(), caps, 100, {"_verification": frozen})["verification"]
    assert pinned_suite(selected) == pinned_suite(frozen)
    changed = request | {"intent": {"decisions": {"logic": {"detail": "different only"}}}}
    assert service.prepare(changed, policy(), caps, 100, {"_verification": selected})["result"]["issue"]
