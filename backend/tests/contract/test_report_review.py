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


def test_pending_review_survives_layout_changes_only():
    state, draft = sample()
    graph = state["flow:district"]
    graph["nodes"][1]["position"] = {"x": -5., "y": 420.}
    assert draft.matches(state) and not draft.result().review.canApprove
    assert graph["nodes"][1]["position"]["y"] == 420.
    graph["nodes"][1]["data"]["reportRules"][0]["value"] = "Lower"
    assert not draft.matches(state)


def test_two_tabs_cannot_overwrite_and_a_replacement_needs_same_record_evidence():
    state, draft = sample(gate=False)
    for value in ("Lower", "invented", "[email]", "email", "D-1", "Upp"):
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


def test_review_api_checks_session_and_scope_again_before_storing_a_decision(monkeypatch):
    from fastapi.testclient import TestClient
    from factory.application.ports.studio import Expired
    from factory.entrypoints.atomix import app

    state, draft = sample()

    class Workspace:
        current = draft
        expired = False

        def issue(self, username, sandbox):
            return "synthetic-session"

        def pending_report(self, username, token, desk):
            if self.expired:
                raise Expired()
            if self.current and self.current.desk == desk and self.current.matches(state):
                return self.current.result()
            return None

        def review_report(self, username, token, change, suggestion):
            if not self.pending_report(username, token, change.desk):
                raise Conflict()
            self.current = review_cells(self.current, change, suggestion)
            return self.current.result() if self.current else None

    store = Workspace()
    monkeypatch.setattr(app.state, "studio", store, raising=False)
    user = "an.tm@acb.example"
    client = TestClient(app, base_url="https://testserver",
                        headers={"X-Atoms-Client": "studio", "X-Atoms-Account": user})
    path = "/api/v1/studio/report/"
    change = decision(draft).model_dump()
    assert client.get(path + draft.desk).status_code == 401
    assert client.post(path + "review", json=change).status_code == 401
    assert client.post("/api/v1/studio/login", json=dict(username=user, password="atoms-demo")).is_success
    assert client.get(path + "unknown").json() is None
    assert client.get(path + draft.desk).json()["review"]["canApprove"] is False
    assert client.post(path + "review", json=change | {"canApprove": True}).status_code == 422
    assert client.post(path + "review", json=change).json()["review"]["revision"] == 2
    assert client.post(path + "review", json=change).status_code == 409
    store.expired = True
    assert client.post(path + "review", json=change).status_code == 401


def amount_draft(source, extracted):
    fields = [dict(name="Ref", type="text"), dict(name="Amount", type="number")]
    rule = dict(op="gt", field="Amount", kind="number", value="0", days=0, flag="")
    items = {"session:district": {"skills": ["textInput", "tableReport"], "versions": [
        dict(checkpoints=[1]*10, request="Review measurements", spec=dict(fields=fields))]}}
    body = ReportRun(desk="district", version=1, lang="en", reviewed=True, reportRules=[rule], text=source)
    view = prepare_report(items, body)
    table = ReportTable(columns=view["columns"], model="test", summary="Measurements",
                        rows=[dict(cells=["Q-1", extracted], evidence=source.splitlines()[-1])])
    return stage_report(items, body, view, table)


def test_signed_decimal_cannot_be_shortened_before_a_numeric_filter_or_during_review():
    source = "Ref: Q-1; Amount: -12.50."
    draft = amount_draft(source, "12")
    assert not draft.result().review.canApprove
    assert len(draft.result().rows) == 1
    for value in ("12", "12.50", "-12", "50"):
        with pytest.raises(ValueError):
            review_cells(draft, decision(draft, value))
    corrected = review_cells(draft, decision(draft, "-12.50"))
    assert corrected.result().review.canApprove and corrected.result().rows == []
    assert amount_draft(source, "-12.50").result().rows == []


def test_bound_csv_correction_cannot_use_an_unmapped_neighbor():
    source = 'Ref,Amount,Other\nQ-1,"USD -1,250.50",93'
    draft = amount_draft(source, "USD -1,250.50")
    assert not draft.result().review.canApprove
    with pytest.raises(ValueError):
        review_cells(draft, decision(draft, "93"))
    checked = review_cells(draft, decision(draft, "", "recheck"), "93")
    assert checked.result().review.findings[0].suggestion == ""
    assert checked.result().review.findings[0].excerpt == "USD -1,250.50"
    corrected = review_cells(draft, decision(draft, "-1,250.50"))
    finding = corrected.findings[1]
    assert source[finding.start:finding.end] == "-1,250.50"
    assert corrected.result().review.canApprove and corrected.result().rows == []


def test_invalid_format_recheck_stays_inside_the_label():
    source = "Ref: Q-1; Amount: USD -1,250.50; Other: 93"
    draft = amount_draft(source, "USD -1,250.50")
    assert not draft.result().review.canApprove
    with pytest.raises(ValueError):
        review_cells(draft, decision(draft, "93"))
    checked = review_cells(draft, decision(draft, "", "recheck"), "93")
    assert checked.result().review.findings[0].suggestion == ""
    assert checked.result().review.findings[0].excerpt == "USD -1,250.50"
    corrected = review_cells(draft, decision(draft, "-1,250.50"))
    assert corrected.result().review.canApprove and corrected.result().rows == []
