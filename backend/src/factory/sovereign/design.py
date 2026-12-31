"""Shared design facts for read-only consultation and durable builds."""
from .decision import DecisionModel

TITLES = {"ledger": "Invoice and PO reconciliation", "web": "Web Knowledge Monitor", "tracker": "Supplier Status Tracker",
          "nudger": "Next-Step Nudger", "documents": "Document Checklist"}
CONTRACTS = {
    "ledger": ("invoice", ["synthetic invoice message", "sample purchase orders", "posted invoice IDs"],
               ["invoice", "code", "billed", "amount", "delta", "decision"], "match, difference, missing PO, duplicate"),
    "web": ("article_id", ["approved feeds", "canonical articles", "last successful baseline"],
            ["case_ref", "decision", "evidence_refs"], "changed, duplicate, conflict, source down"),
    "tracker": ("contract_id + supplier_id + risk_id", ["Ariba", "Risk", "Supplier", "Mail"],
                ["case_ref", "status", "step_id", "owner_ref", "revision"], "ready, waiting, hold, unknown"),
    "nudger": ("case_ref + step_id", ["Waiting handoff", "Directory", "Calendar", "Mail"],
               ["case_ref", "owner_ref", "decision"], "due, early, reply, stale assessment"),
    "documents": ("document_id", ["Document AI fixture", "checklist"],
                  ["case_ref", "decision", "reason_code"], "complete, missing, uncertain"),
}
STRATEGY = DecisionModel("atlas.select", 1, (
    ("denied", "BLOCKED", "PERMISSION_REQUIRED"), ("unknown", "EXTEND", "UNREGISTERED_CAPABILITY"),
    ("same", "REUSE", "EXACT_TESTED_LOCK"), ("similar", "CONFIGURE", "COMPATIBLE_LOCK"),
    ("available", "COMPOSE", "REGISTERED_SKILLS"),
))


def contract(kind: str) -> dict:
    key, sources, fields, _ = CONTRACTS[kind]
    return {"key": key, "sources": sources, "fields": fields,
            "validity": "Read current revisions on run, review and delivery", "sensitive": "masked"}


def acceptance(kind: str) -> dict:
    return {"cases": CONTRACTS[kind][3], "expect": "verified sources",
            "forbid": ["external delivery", "signature", "bypass approval"]}
