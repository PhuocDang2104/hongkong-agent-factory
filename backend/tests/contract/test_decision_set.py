"""Synthetic inputs from the authenticated source loader, independent of model output."""
from decimal import Decimal

import pytest
from pydantic import ValidationError

from factory.domain.decision_set import Claim, DecisionSet, EvidenceRef, Resolution, Scope, resolve_claims
from factory.domain.intent import Intent
from factory.domain.workflow import digest

ROOT = Scope(workspace="studio", target="thread-5", revision=3, authority="session-edit")
REMINDER = ROOT.at(anchor="reminders", field="start")
FILTER = ROOT.at(anchor="filter", field="start")


def source(key, kind="user", **kwargs):
    defaults = dict(version="1", location="p1", digest=digest(key), verified=True)
    return EvidenceRef(source_id=key, kind=kind, **(defaults | kwargs))


def days(key, value, scope=REMINDER, **kwargs):
    fields = dict(domain="integer", unit="calendar_day", evidence=[source(key)])
    return Claim(id=key, scope=scope, value=value, **(fields | kwargs))


@pytest.mark.parametrize("chat,file", [(12, 16), (16, 12)])
def test_conflicting_assignments_are_order_independent(chat, file):
    a = days("a", chat)
    b = days("b", file, evidence=[source("file", "file")])
    independent = days("c", 7, FILTER)
    result = resolve_claims(ROOT, [a, b, independent])
    assert result == resolve_claims(ROOT, [independent, b, a])
    assert not result.ready and result.resolved == [independent]
    assert len(result.conflicts) == 1
    assert {claim.value for claim in result.conflicts[0].claims} == {12, 16}


def test_equal_assignments_retain_every_citation_on_the_wire():
    a, b = days("a", 12), days("b", 12, evidence=[source("file", "file")])
    result = resolve_claims(ROOT, [a, b])
    assert result.ready and len(result.resolved) == 1
    assert {ref.source_id for ref in result.resolved[0].evidence} == {"a", "file"}
    assert result == resolve_claims(ROOT, [b, a])
    payload = result.model_dump_json(by_alias=True)
    assert '"schemaVersion":1' in payload and '"evidenceDigest"' in payload
    assert DecisionSet.model_validate_json(payload) == result


def test_integer_strict_bound_merges_but_continuous_bound_stays_open():
    a, b = days("a", 11, op=">"), days("b", 12, op=">=")
    result = resolve_claims(ROOT, [a, b])
    assert result.ready and len(result.resolved) == 1
    assert (result.resolved[0].op, result.resolved[0].value) == (">=", 12)
    amount = days("c", Decimal("11.25"), op=">", domain="decimal")
    assert resolve_claims(ROOT, [amount]).resolved == [amount]
    with pytest.raises(ValidationError):
        days("d", 10**18, op=">")


@pytest.mark.parametrize("end,ready", [(12, False), (13, True)])
def test_bounds_require_a_non_empty_intersection(end, ready):
    result = resolve_claims(ROOT, [days("a", 11, op=">"), days("b", end, op="<")])
    assert result.ready is ready
    assert bool(result.conflicts) != ready
    if ready:
        assert {(claim.op, claim.value) for claim in result.resolved} == {(">=", 12), ("<=", 12)}


def test_incompatible_units_and_currency_never_convert():
    assert resolve_claims(ROOT, [days("a", 12), days("b", 12, unit="work_day")]).conflicts
    hkd = days("a", Decimal("100.10"), domain="money", unit="amount", currency="HKD")
    usd = days("b", Decimal("100.1"), domain="money", unit="amount", currency="USD")
    assert resolve_claims(ROOT, [hkd, usd]).conflicts
    result = resolve_claims(ROOT, [hkd, usd.model_copy(update={"currency": "HKD"})])
    assert result.ready and len(result.resolved) == 1
    assert DecisionSet.model_validate_json(result.model_dump_json(by_alias=True)) == result
    with pytest.raises(ValidationError):
        days("c", 0.1, domain="money", currency="HKD")
    with pytest.raises(ValidationError):
        days("d", Decimal("2.00"), domain="money")


def test_disjoint_groups_and_measures_are_independent_unknown_overlap_blocks():
    def grouped(key, condition):
        return days(key, 7, ROOT.at(anchor="reminders", field="start", condition=condition))
    a = days("a", 12, ROOT.at(anchor="reminders", field="start", condition="group=west"))
    b = grouped("b", "group=east")
    c = days("c", 16, scope=a.scope, subject="age")
    assert len(resolve_claims(ROOT, [a, b, c]).resolved) == 3
    assert resolve_claims(ROOT, [a, grouped("b", "region=north")]).conflicts
    assert resolve_claims(ROOT, [a, days("b", 7)]).conflicts


def test_inequalities_cannot_masquerade_as_mutually_exclusive_groups():
    a = days("a", 12, ROOT.at("reminders", "start", "age>=3"))
    b = days("b", 16, ROOT.at("reminders", "start", "age>=5"))
    pending = resolve_claims(ROOT, [a, b])
    assert not pending.ready and pending.conflicts[0].reason == "condition"
    assert not resolve_claims(ROOT, [a, b], [answer(pending, choice="a")]).ready


def test_target_bound_scope_and_inconsistent_source_versions_block():
    assert not resolve_claims(REMINDER, [days("b", 16, FILTER)]).ready
    active = days("a", 12, evidence=[source("doc", "file")])
    stale = days("b", 12, evidence=[source("doc", "file", version="2")])
    assert not resolve_claims(ROOT, [active, stale]).ready


def test_impact_orders_open_questions_and_each_answer_covers_only_its_own_field():
    items = [days("a", 12), days("b", 16), days("c", 5, FILTER), days("d", 8, FILTER, priority=5)]
    pending = resolve_claims(ROOT, items)
    assert pending.conflicts[0].claims[0].scope == FILTER
    first = answer(pending, choice="c")
    next_question = resolve_claims(ROOT, items, [first])
    assert len(next_question.conflicts) == 1 and next_question.resolved[0].value == 5
    second = answer(next_question, choice="b", evidence=source("reply2"))
    done = resolve_claims(ROOT, items, [first, second])
    assert done.ready and {c.id for c in done.resolved} == {"c", "b"}
    assert done == resolve_claims(ROOT, items[::-1], [second, first])


def test_reusing_one_replacement_id_across_conflicts_is_rejected_in_any_order():
    items = [days("a", 12), days("b", 16), days("c", 5, FILTER), days("d", 8, FILTER)]
    pending = resolve_claims(ROOT, items)
    changes = [answer(pending, conflict_id=conflict.id, replacement=days(
        "r", 9, conflict.claims[0].scope, evidence=[source("reply")])) for conflict in pending.conflicts]
    for ordered in (items, items[::-1]):
        with pytest.raises(ValueError):
            resolve_claims(ROOT, ordered, changes)


@pytest.mark.parametrize("refs", [[], [source("old", verified=False)], [source("f", "file", verified=False)]])
def test_partial_evidence_cannot_be_hidden_by_a_matching_good_claim(refs):
    result = resolve_claims(ROOT, [days("a", 12), days("b", 12, evidence=refs)])
    assert not result.ready and result.missing
    assert not resolve_claims(ROOT, [days("a", 12)], missing=["truncated"]).ready


def test_out_of_scope_or_uncited_goal_and_approval_are_blocked():
    foreign = ROOT.model_copy(update={"authority": "read-only"}).at(anchor="reminders", field="start")
    assert not resolve_claims(ROOT, [days("a", 12, foreign)]).ready
    for field in ("approval", "goal"):
        claim = Claim(id=field, scope=ROOT.at(anchor="intake", field=field), value=True,
                      evidence=[source("policy", "file")])
        assert not resolve_claims(ROOT, [claim]).ready


def answer(result, **kwargs):
    defaults = dict(actor=ROOT.authority, base_revision=3, evidence_digest=result.evidence_digest,
                    evidence=source("reply"), conflict_id=result.conflicts[0].id)
    return Resolution(**(defaults | kwargs))


def test_explicit_user_choice_keeps_other_decisions_and_evidence():
    items = [days("a", 12), days("b", 16, evidence=[source("doc", "file")]), days("c", 4, FILTER)]
    pending = resolve_claims(ROOT, items)
    chosen = resolve_claims(ROOT, items, [answer(pending, choice="b")])
    assert chosen.ready and chosen.superseded == [items[0]]
    assert {c.id for c in chosen.resolved} == {"b", "c"}
    selected = next(c for c in chosen.resolved if c.id == "b")
    assert selected.supersedes == ["a"]
    assert {ref.source_id for ref in selected.evidence} == {"doc", "reply"}
    assert pending.decision_digest != chosen.decision_digest
    assert not resolve_claims(ROOT, [items[0], selected]).ready


def test_new_value_must_be_a_user_correction_of_exactly_the_same_scope():
    items = [days("a", 12), days("b", 16)]
    pending = resolve_claims(ROOT, items)
    replacement = days("new", 20, evidence=[source("reply")])
    result = resolve_claims(ROOT, items, [answer(pending, replacement=replacement)])
    assert result.ready and result.resolved[0].value == 20
    assert result.resolved[0].supersedes == ["a", "b"]
    wrong = replacement.model_copy(update={"scope": FILTER})
    assert not resolve_claims(ROOT, items, [answer(pending, replacement=wrong)]).ready
    reordered = replacement.model_copy(update={"order": 2})
    assert not resolve_claims(ROOT, items, [answer(pending, replacement=reordered)]).ready


@pytest.mark.parametrize("change", [
    dict(actor="viewer"), dict(base_revision=4), dict(evidence=source("doc", "file")),
    dict(evidence=source("reply", verified=False)), dict(choice="unrelated"),
])
def test_invalid_choices_never_override_a_conflict(change):
    items = [days("a", 12), days("b", 16)]
    choice = answer(resolve_claims(ROOT, items), **({"choice": "a"} | change))
    result = resolve_claims(ROOT, items, [choice])
    assert result.conflicts and not result.ready and not result.superseded


def test_changed_source_or_authority_invalidates_prior_confirmation():
    a, b = days("a", 12), days("b", 16)
    first = resolve_claims(ROOT, [a, b])
    choice = answer(first, choice="a")
    stale = answer(first, choice="a", evidence=source("a", version="2"))
    assert not resolve_claims(ROOT, [a, b], [stale]).ready
    changed = resolve_claims(ROOT, [a, days("b", 16, evidence=[source("b", version="2")])], [choice])
    assert changed.evidence_digest != first.evidence_digest and not changed.ready
    other = ROOT.model_copy(update={"authority": "other-editor"})
    fresh = other.at(anchor="reminders", field="start")
    revised = resolve_claims(other, [days("a", 12, fresh), days("b", 16, fresh)], [choice])
    assert revised.decision_digest != first.decision_digest and not revised.ready


def test_semantic_order_and_typed_values_are_bound():
    a, b = days("a", 12, order=1), days("b", 16, FILTER, order=2)
    first = resolve_claims(ROOT, [a, b])
    assert first == resolve_claims(ROOT, [b, a])
    assert first.decision_digest != resolve_claims(ROOT, [days("a", 12, order=3), b]).decision_digest
    flag = Claim(id="x", scope=FILTER, value=True, evidence=[source("a")])
    assert resolve_claims(ROOT, [flag, Claim(id="y", scope=FILTER, value=1, evidence=[source("b")])]).conflicts


def test_limit_and_duplicate_id_fail_closed():
    with pytest.raises(ValueError):
        resolve_claims(ROOT, [days("a", 12), days("a", 16)])
    with pytest.raises(ValueError):
        resolve_claims(ROOT, [days(f"c{i}", i) for i in range(65)])


def test_legacy_projection_keeps_existing_intent_and_surfaces_open_conflicts():
    intent = Intent(decisions={"goal": {"status": "user", "detail": "Prepare a report"}})
    fields = {("reminders", "start"): "logic"}
    result = resolve_claims(ROOT, [days("a", 12), days("b", 16)])
    view = intent.with_decisions(result, fields)
    assert set(view.decisions) == {"goal", "logic"}
    assert view.decisions["logic"].status == "conflict"
    assert "logic" not in intent.decisions
    done = resolve_claims(ROOT, [days("a", 12), days("b", 16)], [answer(result, choice="a")])
    fact = intent.with_decisions(done, fields).decisions["logic"]
    assert fact.status == "user" and fact.revised and "12" in fact.detail and "16" not in fact.detail


def test_legacy_projection_does_not_invent_a_common_source_for_different_rules():
    fields = {("reminders", "start"): "logic", ("filter", "start"): "logic"}
    items = [days("a", 12), days("b", 4, FILTER, evidence=[source("policy", "file")])]
    fact = Intent().with_decisions(resolve_claims(ROOT, items), fields).decisions["logic"]
    assert fact.status == "assumed" and "12" in fact.detail and "4" in fact.detail
