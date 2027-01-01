"""The only releasable table is the current, verified, server-owned result."""
import pytest

from factory.application.ports.studio import Conflict, Receipt, ReportTable, ReviewCells
from factory.application.services.input_report import prepare_report
from factory.application.services.report_execution import ReportRun
from factory.application.services.report_review import (
    ReportDraft, authorize_receipt, can_approve, review_cells, stage_report,
)


def sample(*, gate=True, enabled=True, required=False):
    fields = [dict(name="Unit", type="text"), dict(name="Zone", type="status", required=required)]
    skills = ["textInput", "tableReport"] + (["hitl"] if gate else [])
    rule = dict(op="eq", field="Zone", kind="text", value="Upper", days=0, flag="")
    nodes = [dict(id=s, type="skill", position=dict(x=1., y=1.),
                  data=dict(skill=s, **({"reportRules": [rule]} if s == "tableReport" else {})))
             for s in [*skills, "output"]]
    graph = dict(nodes=nodes, edges=[dict(id=f"e{i}", source=a["id"], target=b["id"])
                                    for i, (a, b) in enumerate(zip(nodes, nodes[1:]))])
    state = {"session:district": {"skills": skills, "versions": [
        dict(checkpoints=[1]*10, request="Review selected locations", spec=dict(fields=fields))]},
        "flow:district": graph}
    body = ReportRun(desk="district", version=1, lang="en", reviewed=True, reportRules=[rule],
                     sourceKind="ocr", text="D-1 is now Upper. a@b.test\nD-2 is now Lower.")
    view = prepare_report(state, body)
    table = ReportTable(columns=view["columns"], model="test", summary="confidential prior summary",
                        rows=[dict(cells=["D-1", ""], evidence="D-1 is now Upper."),
                              dict(cells=["D-2", "Lower"], evidence="D-2 is now Lower.")])
    return state, stage_report(state, body, view, table, enabled=enabled)


def decision(draft, value="Upper", action="replace"):
    return ReviewCells(desk=draft.desk, reportRef=draft.reportRef, baseRevision=draft.revision,
                       decisions=[dict(recordId="r1", column=1, action=action, value=value)])


def receipt(table=None, status="COMPLETED"):
    return Receipt(version=1, status=status, at=2, trigger="Canvas", action="report",
                   lines=["Unit: D-1 · Zone: Upper"] if table else [], summary="Review", next="", table=table)


def checkpoint(state, table):
    return dict(id="held", graph=state["flow:district"], node="hitl", version=1, approved=[], trigger="Canvas",
                seen=[], context=receipt(table).lines, rows=receipt(table).lines, table=table.model_dump())


def test_uncertain_filter_field_blocks_release():
    state, draft = sample()
    held = draft.result()
    assert len(held.rows) == 2 and held.review.recordIds == ["r1", "r2"]
    assert held.review.outcome.kind == "needs_input" and not can_approve(held, draft)
    assert held.review.findings[0].impact == "filter" and held.review.sourceKind == "ocr"
    assert "a@b.test" not in draft.model_dump_json() and "[email]" in held.review.findings[0].excerpt
    assert ReportDraft.model_validate_json(draft.model_dump_json()).result() == held
    legacy = held.model_copy(update={"review": None})
    for fake in (legacy, held, None):
        with pytest.raises(Conflict):
            authorize_receipt(state, draft.desk, receipt(fake), None, draft)
    held.review.canApprove = True
    held.review.findings.clear()
    assert not can_approve(held, draft)
    with pytest.raises(ValueError):
        sample(enabled=False)


def test_recheck_only_suggests_and_correction_recomputes_before_approval():
    state, draft = sample()
    checked = review_cells(draft, decision(draft, "", "recheck"), "Upper")
    assert checked.result().review.findings[0].suggestion == "Upper"
    assert not can_approve(checked.result(), checked)
    revised = review_cells(checked, decision(checked))
    table = revised.result()
    assert table.review.revision == 3 and table.review.requiresReview
    assert table.review.recordIds == ["r1"] and table.rows[0].cells == ["D-1", "Upper"]
    assert table.review.findings[0].decidedAt == 3 and table.review.findings[0].excerpt == ""
    assert "Lower" not in table.model_dump_json() and "confidential" not in table.summary
    assert draft.table.rows[0].cells[1] == ""
    with pytest.raises(Conflict):
        authorize_receipt(state, revised.desk, receipt(table), None, revised)
    pending = checkpoint(state, table)
    assert not authorize_receipt(state, revised.desk, receipt(status="REVIEW"), pending, revised)
    state["desk:district"] = dict(pendingReview=pending)
    assert authorize_receipt(state, revised.desk, receipt(table), None, revised)
    changed = receipt(table)
    changed.lines.append("injected value")
    with pytest.raises(Conflict):
        authorize_receipt(state, revised.desk, changed, None, revised)
    with pytest.raises(Conflict):
        authorize_receipt(state, revised.desk, receipt(checked.result()), None, revised)


def test_pending_cannot_replace_approved_rules_or_bypass_the_result():
    state, draft = sample()
    revised = review_cells(draft, decision(draft))
    pending = checkpoint(state, revised.result())
    pending["graph"] = {**pending["graph"], "edges": pending["graph"]["edges"][:-1]}
    with pytest.raises(Conflict):
        authorize_receipt(state, revised.desk, receipt(status="REVIEW"), pending, revised)


def test_two_tabs_cannot_overwrite_and_a_replacement_needs_same_record_evidence():
    state, draft = sample(gate=False)
    for value in ("Lower", "invented", "[email]", "Upp"):
        with pytest.raises(ValueError):
            review_cells(draft, decision(draft, value))
    change = decision(draft)
    revised = review_cells(draft, change)
    with pytest.raises(Conflict):
        review_cells(revised, change)
    with pytest.raises(Conflict):
        review_cells(revised, decision(sample()[1]))
    assert authorize_receipt(state, revised.desk, receipt(revised.result()), None, revised)
    state["session:district"]["versions"][0]["request"] = "Changed"
    with pytest.raises(Conflict):
        authorize_receipt(state, revised.desk, receipt(revised.result()), None, revised)


def test_blank_is_explicit_and_optional_decline_never_releases_or_requires_proof():
    state, draft = sample()
    blank = review_cells(draft, decision(draft, "", "blank"))
    assert blank.result().rows == [] and can_approve(blank.result(), blank)
    _, required = sample(required=True)
    with pytest.raises(ValueError):
        review_cells(required, decision(required, "", "blank"))
    assert review_cells(draft, ReviewCells(desk=draft.desk, reportRef=draft.reportRef, baseRevision=1,
                                            decisions=[], decline=True)) is None
    state["desk:district"] = dict(pendingReview=checkpoint(state, draft.result()))
    assert authorize_receipt(state, draft.desk, receipt(status="REJECTED"), None, None)
    with pytest.raises(Conflict):
        authorize_receipt(state, draft.desk, receipt(draft.result()), None, None)
