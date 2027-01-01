"""Run the approved node configuration after the complete source table has been verified."""
from pydantic import Field

from factory.application.ports.studio import ReportRow, ReportTable
from factory.application.services.input_report import ReportRequest
from factory.domain.report_rules import ReportRules, transform


class ReportRun(ReportRequest):
    reportRules: ReportRules = Field(default_factory=list)


def current_graph(items, desk):
    versions = (items.get("session:" + desk) or {}).get("versions") or []
    built = versions[-1].get("factory") if versions else None
    return (items.get("flow:" + desk) or (items.get("desk:" + desk) or {}).get("workflow")
            or (built or {}).get("graph") or {})


def current_rules(items, request):
    graph = current_graph(items, request.desk)
    tables = [n["data"] for n in graph.get("nodes", []) if n["data"]["skill"] == "tableReport"]
    expected = [r.model_dump() for r in request.reportRules]
    if not tables:
        return not expected
    return len(tables) == 1 and (tables[0].get("reportRules") or []) == expected


def execute_rules(table: ReportTable, request: ReportRun):
    return carry_lineage(table, request.reportRules, request.lang)[0]


def carry_lineage(table: ReportTable, rules, lang):
    if not rules:
        return table.model_copy(deep=True), [f"r{i+1}" for i in range(len(table.rows))]
    labels, selected = transform(table.columns, [r.cells for r in table.rows], rules)
    # Recompute the summary. The original summary can disclose rows removed by a filter.
    n, count = len(selected), len(table.rows)
    summary = (f"Kết quả sau khi xử lý bảng · {n}/{count} dòng" if lang == "vi"
               else f"After applying table rules · {n}/{count} rows")
    output = ReportTable(columns=labels, summary=summary, model=table.model,
                         rows=[ReportRow(cells=cells, evidence=table.rows[i].evidence) for i, cells in selected])
    return output, [f"r{i+1}" for i, _ in selected]
