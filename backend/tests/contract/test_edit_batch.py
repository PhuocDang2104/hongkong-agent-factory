"""These tests use the synthetic procurement source, never a running workflow."""
from itertools import permutations

import pytest

from factory.application.ports.studio import PROCUREMENT, SUPPLIER, Outcome, SupplierConfig
from factory.application.services.edit_batch import EditSnapshot, VerifiedEdits, compile_batch, source_coverage
from factory.application.services.edit_capabilities import EditDevice
from factory.application.services.workflow_assistant import Question
from factory.domain import supplier
from factory.domain.workflow import digest


def snapshot(*, actor="procurement", config=None, **state):
    device = EditDevice(**({"version": 2, "verified_edits_v2": True, "baseRevision": 9, "revision": 9} | state))
    return EditSnapshot("workspace", "login", actor, config or SupplierConfig(), device)


def batch(*edits, source="instruction", **state):
    return compile_batch(snapshot(**state), digest(source),
                         [{"target": field, "value": value} for field, value in edits])


@pytest.mark.parametrize("limits", [(17, 9), (9, 17), (50, 7), (4, 13)])
def test_batch_conflict_has_no_preview(limits, monkeypatch):
    def forbidden(*args):
        pytest.fail("An unresolved group cannot run a preview")

    monkeypatch.setattr(supplier, "reconcile", forbidden)
    for edits in permutations([("limit", limits[0]), ("limit", limits[1]), ("sort", "supplier")]):
        outcome = batch(*edits)
        assert isinstance(outcome, Outcome)
        assert outcome.kind == "conflict" and outcome.field == "limit" and outcome.anchor == "filter"


def test_equivalent_values_merge_and_different_anchors_survive():
    config = SupplierConfig()
    result = batch(("minDays", 7), ("reminderDays", 13), ("minDays", 7), config=config)
    assert config == SupplierConfig()
    assert [(c["anchor"], c["field"], c["after"]) for c in result.changes] == [
        ("filter", "minDays", 7), ("gmail", "reminderDays", 13)]
    assert result.preview["after"] == {"rows": 7, "drafts": 5}
    assert result.preview["externalWrites"] == 0
    assert result.preview["affected"] == 4
    assert config.minDays == 0 and result.config.minDays == 7


def test_impact_tracks_live_data_and_boundary(monkeypatch):
    monkeypatch.setattr(supplier, "ARIBA", {"81": ("341", "Example", "Draft", 12),
                                           "82": ("342", "Second", "Draft", 11)})
    result = batch(("reminderDays", 12))
    assert result.preview["after"] == {"rows": 2, "drafts": 1}
    assert batch(("reminderDays", 13)).preview["after"]["drafts"] == 0
    assert result.source_digest != batch(("minDays", 2), source="other").source_digest
    monkeypatch.setattr(supplier, "ARIBA", {})
    assert batch(("minDays", 4)).preview["after"] is None


def test_a_single_bad_field_rejects_every_edit():
    for edit in (("minDays", True), ("limit", "7"), ("sign", True), ("limit", 101), ("language", "zh"),
                 ("reminderDays", -1), ("owner", "secret"), ("approve", True), ("config.limit", 3)):
        assert isinstance(batch(("sort", "supplier"), edit), Outcome)
    assert batch(("minDays", 0)).kind == "no_change"
    assert batch(("reminderDays", 4), config=SupplierConfig(gmail=False)).kind == "unsupported"
    assert batch(("limit", 7), actor="compliance").kind == "policy_denied"
    assert batch(("limit", 7), phase="drafts").reasonCode == "review_locked"
    assert batch(("limit", 7), revision=10).kind == "stale"


def test_compilation_binds_the_source_scope_and_actual_effect():
    first = batch(("limit", 3))
    assert first.binding != batch(("limit", 3), source="another message").binding
    assert first.binding != batch(("limit", 3), baseRevision=8, revision=8).binding
    assert first.binding != batch(("limit", 3), config=SupplierConfig(activeOnly=True)).binding
    assert first.binding == batch(("limit", 3)).binding


def test_omitted_numeric_constraint_must_be_clarified():
    edits = [{"target": "limit", "value": 6}]
    assert source_coverage("Max 14, then max 6", edits).kind == "needs_input"
    assert source_coverage("6 or 14", edits).kind == "needs_input"
    assert source_coverage("Filter over 5 days", [{"target": "minDays", "value": 6}]) is None
    assert source_coverage("Apply 6", edits) is None


def propose(prompt, edits, **fields):
    question = Question(desk=SUPPLIER, prompt=prompt, lang="en", baseRevision=3, editVersion=2, **fields)
    return VerifiedEdits().propose(PROCUREMENT, "sample", {"version": 3, "items": {}}, question, edits)


@pytest.mark.parametrize(("text", "assignments"), [
    ("Only show active suppliers", {"activeOnly": True, "limit": 3}),
    ("Sort by supplier", {"sort": "age", "language": "vi"}),
    ("Filter by wait time", {"minDays": 13}),
    ("Limit to 8 rows", {"limit": 8, "reminderDays": 29}),
    ("Limit to 8 rows", {"minDays": 9}),
    ("Limit to 8 rows", {"reminderDays": 8}),
    ("Limit to 8 rows", {"limit": 8, "readyOnly": True}),
    ("Filter from 11 days", {"minDays": 12}),
    ("Filter strictly over 11 days", {"minDays": 11}),
    ("Remind at 11 days", {"minDays": 11}),
    ("Remind after 11 business days", {"reminderDays": 11}),
    ("Lọc hồ sơ từ 15 ngày và nhắc từ 15 ngày", {"minDays": 15}),
    ("Nhắc từ 23 ngày và lọc hồ sơ từ 12 ngày", {"minDays": 23, "reminderDays": 12}),
    ("Limit to 10 and send automatically", {"limit": 10}),
    ("Limit to 12 and keep only active suppliers", {"limit": 12}),
    ("Limit to 5 and cap at 13 rows", {"limit": 5}),
    ("Do not set the row limit to 18", {"limit": 18}),
    ("What happens if I set the limit to 18?", {"limit": 18}),
    ("Draft emails in Japanese", {"language": "vi"}),
    ("Write the summary in Vietnamese", {"language": "vi"}),
    ("Show at least 8 rows", {"limit": 8}),
    ("Limit to 8 emails", {"limit": 8}),
    ("Limit to 8 USD", {"limit": 8}),
    ("Show only ready contracts", {"activeOnly": True}),
])
def test_unmatched_assignments_are_never_previewed_or_signed(text, assignments, monkeypatch):
    def forbidden(*args):
        pytest.fail("Source mismatch reached the preview")

    monkeypatch.setattr(supplier, "reconcile", forbidden)
    result = propose(text, [{"target": key, "value": value} for key, value in assignments.items()])
    assert result["outcome"]["kind"] == "needs_input"
    assert not {"proposalRef", "changes", "preview"}.intersection(result)


@pytest.mark.parametrize(("text", "assignments"), [
    ("Limit to 18 rows", {"limit": 18}),
    ("Keep only active suppliers", {"activeOnly": True}),
    ("Only show ready to sign contracts", {"readyOnly": True}),
    ("Sort by supplier name", {"sort": "supplier"}),
    ("Use Vietnamese for draft emails", {"language": "vi"}),
    ("Filter by age > 9 days", {"minDays": 10}),
    ("Only show contracts older than 16 days", {"minDays": 17}),
    ("Remind from 10 days and show cases waiting at least 10 days", {"minDays": 10, "reminderDays": 10}),
    ("Prepare follow-up reminders after 28 days", {"reminderDays": 28}),
    ("Lọc hồ sơ trên 18 ngày và nhắc từ 20 ngày", {"minDays": 19, "reminderDays": 20}),
    ("Nhắc sau 8 ngày và giới hạn 12 dòng", {"limit": 12, "reminderDays": 8}),
])
def test_scoped_requests_can_be_signed(text, assignments):
    result = propose(text, [{"target": key, "value": value} for key, value in assignments.items()])
    assert result["outcome"]["kind"] == "proposed" and result["proposalRef"]
    assert {c["field"]: c["after"] for c in result["changes"]} == assignments


def test_form_assignments_come_only_from_the_request():
    values = [{"target": "minDays", "value": 42}, {"target": "language", "value": "vi"}]
    assert propose("Workflow settings", values, formEdits=values)["proposalRef"]
    changed = propose("Workflow settings", [values[0]], formEdits=values)
    assert changed["outcome"]["kind"] == "needs_input" and "proposalRef" not in changed


def test_normalized_day_must_still_match_the_original_operation_and_operand():
    value = [{"target": "minDays", "value": 9}]
    inclusive = [{"target": "minDays", "op": "ge", "value": 9}]
    exclusive = [{"target": "minDays", "op": "gt", "value": 8}]
    assert not source_coverage("Show cases over 8 days", value, exclusive)
    assert not source_coverage("Show cases from 9 days", value, inclusive)
    assert source_coverage("Show cases from 9 days", value, exclusive).kind == "needs_input"
    assert source_coverage("Show cases over 8 days", value, inclusive).kind == "needs_input"
    assert source_coverage("Show cases over 8 days", value, []).kind == "needs_input"
