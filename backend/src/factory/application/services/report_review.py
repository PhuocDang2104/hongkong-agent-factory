"""Server-owned, revisioned evidence for the reviewed input report workflow."""
from hashlib import sha256
import json
from typing import Literal
from uuid import uuid4

from pydantic import Field

from factory.application import telemetry
from factory.application.ports.documents import REPORT_SOURCES
from factory.application.ports.studio import (
    CellFinding, Conflict, Key, Model, Outcome, ReportReview, ReportTable, ReviewCells,
)
from factory.application.services.field_coverage import assess_cells, evidenced_value, snippet
from factory.application.services.report_execution import carry_lineage, current_graph
from factory.application.services.report_records import evidence_records
from factory.domain.report_rules import ReportRules, SORT, validate_fields


def _without_positions(graph):
    if not graph:
        return graph
    return {**graph, "nodes": [{k: v for k, v in node.items() if k != "position"}
                               for node in graph["nodes"]]}


def _scope(items, desk):
    session = items.get("session:" + desk) or {}
    versions = session.get("versions") or []
    if not versions or items.get("deleted:" + desk):
        raise Conflict()
    version = versions[-1]
    workflow = _without_positions(current_graph(items, desk))
    factory = version.get("factory")
    if factory and factory.get("graph"):
        version = {**version, "factory": {**factory, "graph": _without_positions(factory["graph"])}}
    skills = session.get("skills") or []
    gate = "hitl" in skills or any(n["data"]["skill"] == "hitl" for n in workflow.get("nodes", []))
    # Deliberately exclude chat, layout and unrelated workspace changes.
    # Never reuse a draft checked under earlier evidence rules.
    content = ["typed-spans-v3", len(versions), version, skills, workflow]
    digest = sha256(json.dumps(content, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
    return digest, gate


def _record(findings):
    count = sum(f.status == "uncertain" for f in findings)
    with telemetry.observe("studio.coverage", uncertain_count=count, criteria_required=len(findings),
                           criteria_checked=len(findings) - count,
                           reason_code="unverified" if count else "verified") as event:
        event["outcome"] = "waiting" if count else "checked"


class ReportDraft(Model):
    """Private workspace item. Contains derived rows and short, masked excerpts only."""
    desk: Key
    version: int
    lang: Literal["en", "vi"]
    sourceKind: Literal["text", "ocr"]
    scope: str
    gate: bool
    rules: ReportRules
    table: ReportTable
    findings: list[CellFinding]
    field_review_v2: bool
    reportRef: Key = Field(default_factory=lambda: uuid4().hex)
    revision: int = 1

    def matches(self, items):
        return (self.scope, self.gate) == _scope(items, self.desk)

    def result(self):
        blocked = any(f.status == "uncertain" for f in self.findings)
        output, ids = carry_lineage(self.table, [] if blocked else self.rules, self.lang)
        if blocked or self.revision > 1 and not self.rules:
            output.summary = (("Cần kiểm tra ô" if self.lang == "vi" else "Review cells") if blocked else
                              ("Đã tính lại kết quả" if self.lang == "vi" else "Recomputed report"))
        # Only warnings or explicit decisions travel to the browser. A filtered
        # record must not leak via the model summary, a finding or an excerpt.
        findings = [x.model_copy() for x in self.findings
                    if x.recordId in ids and x.status in ("uncertain", "corrected")]
        output.review = ReportReview(
            field_review_v2=self.field_review_v2, reportRef=self.reportRef, revision=self.revision,
            sourceKind=self.sourceKind, recordIds=ids, canApprove=not blocked, requiresReview=self.gate,
            findings=findings,
            outcome=Outcome(kind="needs_input", reasonCode="unverified", nextAction="review_cells")
            if blocked else None)
        return output


def stage_report(items, body, view, table, *, enabled=True):
    if table.columns != view["columns"] or table.review is not None:
        raise ValueError("Invalid source schema")
    validate_fields(table.columns, body.reportRules)
    records = evidence_records(view["source"], table)
    findings = assess_cells(records, table, view["field_specs"])
    for finding in findings:
        column = finding.column
        index = int(finding.recordId[1:]) - 1
        record = records[index]
        for rule in body.reportRules:
            if rule.field != table.columns[column]:
                continue
            impact = "sort" if rule.op in SORT else "flag" if rule.flag else "filter"
            if finding.impact != "filter":
                finding.impact = impact
            if finding.status != "uncertain" and not rule.accepts(table.rows[index].cells[column]):
                finding.status, finding.reason = "uncertain", "invalid_format"
                start, end, finding.excerpt = snippet(record, finding.start - record.start, column, table.columns)
                finding.start, finding.end = record.start + start, record.start + end
    _record(findings)
    if not enabled and any(x.status == "uncertain" for x in findings):
        raise ValueError("Unverified report")
    scope, gate = _scope(items, body.desk)
    return ReportDraft(desk=body.desk, version=body.version, lang=body.lang, scope=scope, gate=gate,
                       sourceKind=body.sourceKind, rules=body.reportRules, field_review_v2=enabled,
                       table=table, findings=findings)


def review_cells(draft: ReportDraft, change: ReviewCells, suggestion=""):
    if (draft.desk != change.desk or draft.reportRef != change.reportRef
            or draft.revision != change.baseRevision):
        raise Conflict()
    if change.decline:
        return None
    revised = draft.model_copy(deep=True)
    revised.revision += 1
    pending = {(x.recordId, x.column): x for x in revised.findings if x.status == "uncertain"}
    for decision in change.decisions:
        finding = pending.get((decision.recordId, decision.column))
        if not finding or not draft.field_review_v2:
            raise Conflict()
        if decision.action == "recheck":
            # A suggestion never authorizes its own use.
            finding.suggestion = suggestion if evidenced_value(finding, suggestion, revised.findings) else ""
            continue
        value = decision.value.strip()
        index = int(finding.recordId[1:]) - 1
        if decision.action == "blank":
            if not finding.canBlank:
                raise ValueError("Field cannot be blank")
            finding.reason = "confirmed_blank"
        else:
            match = evidenced_value(finding, value, revised.findings)
            if (not match or finding.reason in ("binding_mismatch", "required_missing")
                    or any(not rule.accepts(value) for rule in draft.rules
                           if rule.field == draft.table.columns[finding.column])):
                raise ValueError("Value not supported by this record")
            finding.start, finding.end = finding.start + match.start(), finding.start + match.end()
            finding.reason = "source_selected"
        revised.table.rows[index].cells[finding.column] = value
        finding.status, finding.decidedAt = "corrected", revised.revision
        finding.excerpt, finding.suggestion = "", ""
    _record(revised.findings)
    return revised


def can_approve(result, draft):
    """Never accept a release bit, desk name or trace from the client as proof."""
    return bool(draft and result and result.review and result.review.canApprove and result == draft.result())


def _lines(table):
    return [" · ".join(f"{key}: {value or '—'}" for key, value in zip(table.columns, row.cells))
            for row in table.rows]


def _check_gate(graph, node, rules):
    kinds = {n["data"]["skill"]: n["id"] for n in graph["nodes"]}
    sources = set(kinds).intersection(REPORT_SOURCES)
    if (len(kinds) != len(graph["nodes"]) or not sources or kinds.get("hitl") != node
            or set(kinds) != sources | {"tableReport", "hitl", "output"}
            or any(n["data"].get("recipe") for n in graph["nodes"])):
        raise Conflict()
    report = kinds["tableReport"]
    table = next(n for n in graph["nodes"] if n["id"] == report)["data"]
    expected = {(kinds[s], report) for s in sources} | {(report, node), (node, kinds["output"])}
    if (len(expected) != len(graph["edges"])
            or expected != {(e["source"], e["target"]) for e in graph["edges"]}
            or (table.get("reportRules") or []) != [r.model_dump() for r in rules]):
        raise Conflict()


def authorize_receipt(items, desk, receipt, after, draft):
    """Called under the workspace lock. Return True only to consume a terminal draft."""
    before = (items.get("desk:" + desk) or {}).get("pendingReview")
    if receipt is None:
        if before != after:
            raise Conflict()
        return False
    if receipt.next or receipt.sheet or receipt.trigger != "Canvas" or receipt.action != "report":
        raise Conflict()
    if receipt.status in ("FAILED", "REJECTED"):
        if receipt.lines or receipt.table or after or bool(before) != (receipt.status == "REJECTED"):
            raise Conflict()
        return bool(before)
    if not draft or draft.desk != desk or not draft.matches(items) or receipt.version != draft.version:
        raise Conflict()
    if receipt.status == "REVIEW":
        if before or not after or receipt.table or receipt.lines or not draft.gate:
            raise Conflict()
        table = ReportTable.model_validate(after.get("table")) if after.get("table") else None
        if (not can_approve(table, draft) or after["version"] != draft.version or after["approved"]
                or after["trigger"] != "Canvas" or after["context"] != _lines(table)
                or after["rows"] != _lines(table)):
            raise Conflict()
        _check_gate(after["graph"], after["node"], draft.rules)
        return False
    if (after or draft.gate != bool(before) or not can_approve(receipt.table, draft)
            or receipt.lines != _lines(receipt.table)
            or before and (not before.get("table") or ReportTable.model_validate(before["table"]) != receipt.table)):
        raise Conflict()
    return True
