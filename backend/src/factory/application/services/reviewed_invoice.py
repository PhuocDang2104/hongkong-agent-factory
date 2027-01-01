"""Read-only, source-reviewed order comparison for the exact Skills example."""
from .business_checks import frozen_examples

INVOICE_BRIEF = (
    "Create a manual invoice reconciliation agent using only the ATOMS sample orders table. "
    "Separate rows missing either the invoice total (billed) or PO total (amount) for review. "
    "Zero is a valid amount. For complete rows calculate the VND difference (delta) as billed minus amount. "
    "Show only nonzero differences in Studio with these columns in order — PO code (code), invoice number "
    "(invoice), billed, amount and delta."
)
INVOICE_DESCRIPTION = "Reconcile invoices Compare invoice and order totals and flag incomplete rows separately."


def reviewed_invoice(body):
    if body.brief != INVOICE_BRIEF or body.description != INVOICE_DESCRIPTION:
        return None
    # Partition incomplete source rows before subtracting. The table compiler
    # checks the fields and each operation against the current training edition.
    interface = dict(kind="sheet", source="orders",
                     inputs=["code", "request", "vendor", "invoice", "amount", "billed"],
                     types=["text"] * 4 + ["number"] * 2,
                     outputs=["code", "invoice", "billed", "amount", "delta"],
                     output_types=["text"] * 2 + ["number"] * 3)
    cases = [
        dict(inputs=[["A", "R", "V", "I1", "10", "14"], ["B", "R", "V", "I2", "2", "2"],
                     ["C", "R", "V", "I3", "8", "0"]],
             expected=[["A", "I1", "14", "10", "4"], ["C", "I3", "0", "8", "-8"]], exceptions=[]),
        dict(inputs=[["D", "R", "V", "I4", "", "9"], ["E", "R", "V", "I5", "5", ""],
                     ["F", "R", "V", "I6", "0", "7"]],
             expected=[["F", "I6", "7", "0", "7"]], exceptions=[0, 1]),
    ]
    examples = frozen_examples(INVOICE_BRIEF, interface, {"cases": cases}, version="reviewed-invoice@1")
    return {"_examples": examples, "design": {
        "source": "orders", "title": "Reconcile invoices", "business": "invoice-reconciliation",
        "required": ["billed", "amount"],
        "steps": [
            {"skill": "compute", "args": ["billed", "-", "$amount", "delta"]},
            {"skill": "filter", "args": ["delta", "!=", "0"]},
            {"skill": "select", "args": ["code", "invoice", "billed", "amount", "delta"]},
        ],
    }}
