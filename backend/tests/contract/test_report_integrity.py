"""Test coverage and grounding on sources unrelated to demo agents."""
import json

import pytest

from factory.adapters.models import workflow_assistant
from factory.adapters.models.model_api import normalize
from factory.adapters.models.model_retry import current_attempt
from factory.adapters.models.output_schema import InvalidModelOutput
from factory.application.services.input_report import ReportMismatch, extract_report, report_plan


PORTS = {
    "columns": ["Ref", "Dock"],
    "language": "en",
    "purpose": "List arrival docks",
    "source": "Ship movements\n\nV-14 docked at West.\nV-24 awaiting assignment.\nDock: East. Ship V-71.",
}
COMPLETE = {"r1": ["V-14", "West"], "r2": ["V-24", ""], "r3": ["V-71", "East"]}


def reply(rows):
    text = json.dumps({"summary": "Reviewed records", "rows": rows})
    return {"status": "completed", "output": [{"content": [{"type": "output_text", "text": text}]}]}


def test_all_source_positions_required_independently_of_model_output():
    payload, validate = report_plan(PORTS, "test")
    source = json.loads(payload["input"])
    assert source["heading"] == "Ship movements"
    assert list(source["records"].values()) == PORTS["source"].splitlines()[2:]
    assert payload["text"]["format"]["schema"]["properties"]["rows"]["required"] == list(COMPLETE)
    table = validate(reply(dict(reversed(COMPLETE.items()))))
    assert [r.cells for r in table.rows] == list(COMPLETE.values())
    assert table.rows[-1].evidence == "Dock: East. Ship V-71."
    assert table.rows[1].cells[1] == ""


@pytest.mark.parametrize("damaged", [
    {"r1": COMPLETE["r1"], "r2": COMPLETE["r2"]},
    COMPLETE | {"r3": COMPLETE["r1"]},
    COMPLETE | {"r2": ["V-24", "East"]},
    COMPLETE | {"r3": ["V-71", ""]},
    COMPLETE | {"r1": ["V-14"]},
    COMPLETE | {"r2": ["", ""]},
    COMPLETE | {"r4": ["V-14", "West"]},
])
def test_missing_extra_displaced_or_unsupported_data_cannot_reach_review(damaged):
    with pytest.raises(ReportMismatch):
        extract_report(PORTS, "test", lambda _: reply(damaged))


def test_source_semantic_validation_shares_retry_budget_with_schema_validation(monkeypatch):
    seen = []

    def answer(payload, timeout):
        seen.append(current_attempt())
        assert 0 < timeout <= 25
        if len(seen) == 1:
            return reply(COMPLETE | {"r3": ["V-71", ""]})
        assert "labelled_value_missing at $.rows.r3[1]" in payload["instructions"]
        assert "Ship movements" not in payload["instructions"]
        return reply(COMPLETE)

    monkeypatch.setattr(workflow_assistant, "_response", answer)
    table = workflow_assistant.WorkflowAdvisor().report(PORTS)
    assert seen == [1, 2]
    assert table.rows[-1].cells == COMPLETE["r3"]


def test_bad_retry_is_rejected_instead_of_approving_a_partial_result(monkeypatch):
    seen = []

    def answer(payload, timeout):
        seen.append(current_attempt())
        if len(seen) == 1:
            data = {"choices": [{"finish_reason": "stop", "message": {"role": "assistant", "content":
                    json.dumps({"summary": "Done", "rows": {"r1": COMPLETE["r1"]}})}}]}
            return normalize(data, payload)
        return reply(COMPLETE | {"r1": ["V-14", "East"]})

    monkeypatch.setattr(workflow_assistant, "_response", answer)
    with pytest.raises(InvalidModelOutput, match="copy_exact_value"):
        workflow_assistant.WorkflowAdvisor().report(PORTS)
    assert seen == [1, 2]


def test_dated_heading_kept_separate_from_reference_rows_after_ocr():
    source = "Inventory, date: 2029-05-04\n\nUnit R-7, name: Green\nUnit R-8, name: Blue"
    payload, validate = report_plan({"columns": ["Unit", "Name"], "source": source}, "test")
    assert json.loads(payload["input"])["heading"] == "Inventory, date: 2029-05-04"
    table = validate(reply({"r1": ["R-7", "Green"], "r2": ["R-8", "Blue"]}))
    assert len(table.rows) == 2


def test_csv_column_order_quotes_and_empty_values_are_preserved():
    view = {"columns": ["Name", "Code", "Note"], "source":
            'Code,Name,Note\r\n12,"Wu, Li",\r\n42,"The ""Sea""","Line one\nLine two"'}
    table = extract_report(view, "test", lambda _: reply({"r1": ["x"]*3, "r2": ["y"]*3}))
    assert table.rows[0].cells == ["Wu, Li", "12", ""]
    assert table.rows[1].cells == ['The "Sea"', "42", "Line one\nLine two"]
    assert '""Sea""' in table.rows[1].evidence


def test_repeated_ids_are_not_merged_and_wrapped_paragraphs_are_not_split():
    view = {"columns": ["Ref", "Color"], "source":
            "Specimens\n\nRef: X-9\nColor: Red\n\nRef: X-9\nColor: Gray"}
    rows = {"r1": ["X-9", "Red"], "r2": ["X-9", "Gray"]}
    table = extract_report(view, "test", lambda _: reply(rows))
    assert [row.cells for row in table.rows] == list(rows.values())


def test_unstructured_notes_preserve_context_and_reject_empty_raw_report():
    text = "Asset: N-93\nInspection moved to Tuesday.\nWednesday supersedes Tuesday."
    payload, validate = report_plan({"columns": ["Asset", "Date"], "source": text}, "test")
    assert json.loads(payload["input"])["source"] == text
    table = validate(reply([{"cells": ["N-93", "Wednesday"], "evidence": "Wednesday supersedes Tuesday"}]))
    assert len(table.rows) == 1
    with pytest.raises(ReportMismatch):
        validate(reply([]))


@pytest.mark.parametrize("source", [
    "Code,State\nabc,open\nxyz,closed,extra",
    "Code,State\n" + "\n".join(f"K{i},open" for i in range(21)),
    "\n".join(f"Asset K-{i} is open" for i in range(21)),
])
def test_inconsistent_or_oversized_sources_fail_before_model(source):
    with pytest.raises(ValueError):
        extract_report({"columns": ["Code", "State"], "source": source}, "test", lambda _: pytest.fail())
