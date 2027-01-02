"""Exact, read-only sample requests reviewed with their corresponding Studio plans.

Nothing from an incoming request is copied into the plans. A different brief, description
or capability set requires a new audit. Even a match is only a candidate for Factory's
current compiler and sandbox, never an assessment, preview ticket or permission to run.
"""
from .business_checks import frozen_examples
from .reviewed_invoice import reviewed_invoice


_PREVIOUS_BRIEF = (
    "Create a manual agent for one run at a time. I paste and review a sample procurement message. "
    "Extract the exact Item, Status and Owner into a table. Leave missing cells empty. "
    "Show a summary and source evidence in Studio. I review the table before approving the result. "
    "I update the original spreadsheet myself.\n\n"
    "Sample message\nPrinter — Awaiting quote — Lan"
)
_PREVIOUS_DESCRIPTION = (
    "Procurement table · One run Printer — Awaiting quote — Lan "
    "Turn one sample message into a table with the item, status and owner. No extension is required. "
    "Review the table in Studio. You update the original spreadsheet yourself."
)

_LOG = (
    "The example log shows 12 switches between Zalo and Excel. "
    "On 9 occasions, the user copied from chat, pasted into a spreadsheet and saved."
)
PROCUREMENT_BRIEF = f"""Turn a procurement message into a table

What Mirror observed in this example
{_LOG} The log records actions only. I supply the sample message below.

Create a manual agent for one run at a time.
1. When I press Run, let me paste and review one procurement message.
2. Create one row with Item, Status and Owner in that order. Keep the exact wording from the message.
3. Leave missing cells blank and flag what is missing. Never guess.
4. Show the row, the original message and a short summary in Studio. Wait for me to compare them and approve the result.
5. Keep the approved result in Studio. I update the original spreadsheet myself.

Sample message
Printer — Awaiting quote — Lan

Expected row
Item | Status | Owner
Printer | Awaiting quote | Lan"""
_LABELED_BRIEF = "Example — " + PROCUREMENT_BRIEF
PROCUREMENT_DESCRIPTION = (
    f"Procurement table · One run Printer — Awaiting quote — Lan {_LOG} "
    "Paste one message for Pip to extract the item, status and owner. "
    "You review the row and update the original spreadsheet yourself."
)


def reviewed_example(body):
    if (body.language != "en" or body.device.protocol or body.recipes):
        return None
    # Open tabs may still hold an earlier exact pair. Never mix versions or
    # copy an edited prompt into a reviewed plan.
    if body.input_reports and (body.brief, body.description) == (PROCUREMENT_BRIEF, PROCUREMENT_DESCRIPTION):
        brief, version = PROCUREMENT_BRIEF, "reviewed-procurement@3"
    elif body.input_reports and (body.brief, body.description) == (_LABELED_BRIEF, PROCUREMENT_DESCRIPTION):
        brief, version = _LABELED_BRIEF, "reviewed-procurement@2"
    elif body.input_reports and (body.brief, body.description) == (_PREVIOUS_BRIEF, _PREVIOUS_DESCRIPTION):
        brief, version = _PREVIOUS_BRIEF, "reviewed-procurement@1"
    else:
        return reviewed_invoice(body)

    # Manual, reviewed text only. A second, explicit review gates output. There is no
    # connector, browser instruction, external write, schedule or dynamically added skill.
    path = ("textInput", "tableReport", "hitl", "output")
    cases = [dict(inputs=rows, expected=rows, reviews=[rows]) for rows in (
        ["Printer | Awaiting quote | Lan | S1"],
        ["Dock | Ordered | Mai | S2", "Cable | | Minh | S3"],
    )]
    return {
        "_examples": frozen_examples(brief, {"kind": "report_rows"}, {"cases": cases}, version=version),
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
        "model": version,
    }
