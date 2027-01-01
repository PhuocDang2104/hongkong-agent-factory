"""These tests use the synthetic procurement source, never a running workflow."""
from itertools import permutations

import pytest

from factory.application.ports.studio import Outcome, SupplierConfig
from factory.application.services.edit_batch import EditSnapshot, compile_batch, source_coverage
from factory.application.services.edit_capabilities import EditDevice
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
