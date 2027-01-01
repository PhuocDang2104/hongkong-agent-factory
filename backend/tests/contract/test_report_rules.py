import json

import pytest
from pydantic import ValidationError

from factory.adapters.models.report_editor import edit_report
from factory.application.ports.studio import Graph, ReportTable
from factory.application.services.report_execution import ReportRun, current_rules, execute_rules
from factory.domain.report_rules import ReportRule, transform


def rule(op, field, kind="text", value="", days=0, flag=""):
    return ReportRule(op=op, field=field, kind=kind, value=value, days=days, flag=flag)


def run(*rules):
    return ReportRun(desk="uploads", version=1, reviewed=True, text="source", lang="en", reportRules=list(rules))


def test_post_extract_keeps_duplicate_keys_evidence_and_stable_ties():
    report = ReportTable(columns=["Dept", "Quantity", "Units"], model="test", summary="Unfiltered summary",
                         rows=[dict(cells=c, evidence=str(i)) for i, c in enumerate([
                             ["west", "1,125", "kg"], ["east", "15.50", "kg"], ["East", "16", "Kg"],
                             ["west", "10000", "lb"], ["east", "15", "kg"], ["north", "", "kg"]])])
    units = rule("eq", "Units", value="KG")
    result = execute_rules(report, run(units, rule("gt", "Quantity", "number", "15"), rule("asc", "Dept")))
    assert [r.evidence for r in result.rows] == ["1", "2", "0"]
    assert len(report.rows) == 6 and result.summary != report.summary
    empty = execute_rules(report, run(rule("lt", "Quantity", "number", "-1")))
    assert empty.rows == []
    assert not current_rules({"flow:uploads": {"nodes": [{"data": {"skill": "tableReport"}}]}}, run(units))
    assert current_rules({"flow:uploads": {"nodes": [{"data": {"skill": "tableReport",
                                                               "reportRules": [units.model_dump()]}}]}}, run(units))


def test_date_windows_allow_zero_and_leap_days_and_preserve_missing():
    rows = [["27 Feb 2028"], ["2028-02-28"], ["29 Feb 2028"], ["1 March 2028"], ["2028年3月2日"], [""]]
    labels, selected = transform(["End"], rows, [rule("within", "End", "date", "2028-02-28", 2, "Attention")])
    assert labels == ["End", "Attention"]
    assert [r[1] for _, r in selected] == ["", "✓", "✓", "✓", "", ""]
    assert all(len(row) == 1 for row in rows)
    assert transform(["End"], rows, [rule("within", "End", "date", "2028-02-29")])[1] == [(2, rows[2])]
    with pytest.raises(ValueError):
        transform(["End"], [["01/02/2029"]], [rule("within", "End", "date", "2029-01-01", 7)])


def test_ungrounded_or_non_data_edits_fail_closed():
    with pytest.raises(ValueError):
        transform(["Age"], [["12"]], [rule("gt", "Count", "number", "1")])
    with pytest.raises(ValueError):
        transform(["Age"], [["12"]], [rule("gt", "Age", "number", "1", flag="AGE")])
    with pytest.raises(ValidationError):
        rule("eval", "Cost")
    with pytest.raises(ValidationError):
        rule("gt", "Cost", "number", "1e999")
    with pytest.raises(ValidationError):
        Graph(nodes=[dict(id="out", position=dict(x=0., y=1.), type="skill",
                          data=dict(skill="output", reportRules=[rule("desc", "Cost")]))], edges=[])


def test_planner_retries_invalid_column_and_accepts_a_validated_date_literal():
    request = dict(workflow=dict(fields=["Return"], agent="Rentals", goal="summarize",
                                 visible_canvas={}, report_rules=[]),
                   recent_conversation=[], ui_language="en", latest_question="Highlight returns this week")
    attempts = []

    def complete(payload, remaining):
        attempts.append(payload)
        target = "other" if len(attempts) == 1 else "Return"
        plan = rule("within", target, "date", "2028-07-02", 7, "Soon")
        return dict(status="completed", output=[dict(type="function_call", name="propose_report_rules",
                    call_id="edit", arguments=json.dumps({"rules": [plan.model_dump()]}))])

    result = edit_report(request, complete)
    assert result["reportRules"][0]["field"] == "Return"
    assert len(attempts) == 2 and "invalid_report_rule" in attempts[-1]["instructions"]


def test_lineage_keeps_original_ids_through_filter_flag_limit_and_stable_sort():
    from factory.application.services.report_review import carry_lineage
    table = ReportTable(columns=["Region", "Qty"], model="test", summary="All",
                        rows=[dict(cells=[name, count], evidence=f"{name} / {count}") for name, count in
                              [("B", "1"), ("A", "2"), ("A", "3"), ("B", "4")]])
    rules = [rule("gt", "Qty", "number", "1"), rule("desc", "Region"),
             rule("gt", "Qty", "number", "2", flag="Large"), rule("limit", "", "number", "2")]
    result, ids = carry_lineage(table, rules, "en")
    assert ids == ["r4", "r2"]
    assert [r.cells for r in result.rows] == [["B", "4", "✓"], ["A", "2", ""]]
    assert [r.evidence for r in result.rows] == ["B / 4", "A / 2"]
    assert table.rows[0].cells == ["B", "1"]


def test_current_rules_cover_an_initial_built_graph_without_a_saved_canvas():
    order = rule("asc", "Rank", "number")
    graph = {"nodes": [{"data": {"skill": "tableReport", "reportRules": [order.model_dump()]}}]}
    items = {"session:uploads": {"versions": [{"factory": {"graph": graph}}]}}
    assert not current_rules(items, run())
    assert current_rules(items, run(order))
