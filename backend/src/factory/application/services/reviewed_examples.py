"""Exact, read-only sample requests reviewed with their corresponding Studio plans.

Nothing from an incoming request is copied into the plans. A different brief, description
or capability set requires a new audit. Even a match is only a candidate for Factory's
current compiler and sandbox, never an assessment, preview ticket or permission to run.
"""
from .business_checks import frozen_examples
from .reviewed_invoice import reviewed_invoice


PROCUREMENT_BRIEF = (
    "Create a manual agent for one run at a time. I paste and review a sample procurement message. "
    "Extract the exact Item, Status and Owner into a table. Leave missing cells empty. "
    "Show a summary and source evidence in Studio. I review the table before approving the result. "
    "I update the original spreadsheet myself.\n\n"
    "Sample message\nPrinter — Awaiting quote — Lan"
)
PROCUREMENT_DESCRIPTION = (
    "Procurement table · One run Printer — Awaiting quote — Lan "
    "Turn one sample message into a table with the item, status and owner. No extension is required. "
    "Review the table in Studio. You update the original spreadsheet yourself."
)


def reviewed_example(body):
    if (body.language != "en" or body.device.protocol or body.recipes):
        return None
    if not (body.input_reports and body.brief == PROCUREMENT_BRIEF and body.description == PROCUREMENT_DESCRIPTION):
        return reviewed_invoice(body)

    # Manual, reviewed text only. A second, explicit review gates output. There is no
    # connector, browser instruction, external write, schedule or dynamically added skill.
    path = ("textInput", "tableReport", "hitl", "output")
    cases = [dict(inputs=rows, expected=rows, reviews=[rows]) for rows in (
        ["Printer | Awaiting quote | Lan | S1"],
        ["Dock | Ordered | Mai | S2", "Cable | | Minh | S3"],
    )]
    return {
        "_examples": frozen_examples(PROCUREMENT_BRIEF, {"kind": "report_rows"}, {"cases": cases},
                                     version="reviewed-procurement@1"),
        "spec": {
            "title": "Procurement table",
            "fields": [{"name": name, "type": "text"} for name in ("Item", "Status", "Owner")],
            "layout": "Table", "formula": "Sum", "accent": "blue", "search": True,
            "csv": False, "summary": True,
        },
        "steps": [
            dict(id=key, skill=key, label="", parents=[path[i - 1]] if i else [], parameter="", rules=[])
            for i, key in enumerate(path)
        ],
        "reply": "Run with a sample message and review the table. You update the original spreadsheet yourself.",
        "model": "reviewed-procurement@1",
    }
