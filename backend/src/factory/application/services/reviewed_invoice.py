"""Read-only, source-reviewed order comparison for the exact Skills example."""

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
    return {"design": {
        "source": "orders", "title": "Reconcile invoices", "business": "invoice-reconciliation",
        "required": ["billed", "amount"],
        "steps": [
            {"skill": "compute", "args": ["billed", "-", "$amount", "delta"]},
            {"skill": "filter", "args": ["delta", "!=", "0"]},
            {"skill": "select", "args": ["code", "invoice", "billed", "amount", "delta"]},
        ],
    }}
