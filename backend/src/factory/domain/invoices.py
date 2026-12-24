"""The invoice recorder's closed vocabulary. All amounts are integer VND."""
from collections import Counter
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from .workflow import digest

Sign = Literal["invoice_minus_po", "po_minus_invoice"]
Scope = Literal["all", "exceptions"]
Action = Literal["open", "map_po", "map_amount", "lookup", "zero", "formula_plus",
                 "formula_minus", "save", "invoice_minus_po", "po_minus_invoice", "all", "exceptions"]
SIGNS = ("invoice_minus_po", "po_minus_invoice")
SCOPES = ("all", "exceptions")
SKILLS = ("invoice.read@1", "orders.lookup@1", "dc04.check@1", "ledger.filter@1", "ledger.preview@1")


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class Trace(Strict):
    source: Literal["practice", "sample", "day"]
    actions: list[Action] = Field(min_length=1, max_length=64)
    title: str = Field(min_length=1, max_length=60)


def interpret(actions: list[str]) -> dict:
    """Replay an allowlisted trace. A displayed zero alone has two possible explanations."""
    sign = scope = None
    flow = []
    evidence = {}
    for index, action in enumerate(actions, 1):
        if action in SIGNS:
            sign = action
            evidence["sign"] = index
        elif action in SCOPES:
            scope = action
            evidence["scope"] = index
        else:
            if action in ("formula_plus", "formula_minus"):
                sign = SIGNS[0 if action == "formula_plus" else 1]
                evidence["sign"] = index
                action = "zero"
            flow.append(action)
            evidence[action] = index
    if flow[:1] != ["open"] or len(flow) != 6 or set(flow[1:3]) != {"map_po", "map_amount"} \
            or flow[3:] != ["lookup", "zero", "save"] or not (sign and scope):
        raise ValueError("INCOMPLETE_DEMONSTRATION")
    return {"sign": sign, "scope": scope, "evidence": evidence}


def compile_invoice(trace: Trace) -> dict:
    settings = interpret(trace.actions)
    spec = {
        "kind": "invoice_reconciliation", "version": 1, "trigger": "manual",
        "title": trace.title.strip(), "policy": "DC-04@1", "source": trace.source,
        "skills": list(SKILLS), "keys": ["po", "vendor"], "duplicate_key": ["vendor", "invoice"],
        "columns": {"po": "invoice.po", "billed": "invoice.billed", "amount": "orders.amount"},
        "target": "sample_ledger", **settings,
    }
    if not spec["title"]:
        raise ValueError("EMPTY_TITLE")
    return spec | {"digest": digest(spec)}


def execute_invoice(spec, invoices, orders, *, calculate=None):
    """Compute exceptions before selecting rows. A single-row view still sees the full register."""
    if (spec["skills"] != list(SKILLS) or spec["sign"] not in SIGNS or spec["scope"] not in SCOPES
            or spec["digest"] != digest({k: v for k, v in spec.items() if k != "digest"})):
        raise ValueError("INVALID_RELEASE")
    counts = Counter((row["vendor"], row["invoice"]) for row in invoices)
    rows = []
    for invoice in invoices:
        matches = [o for o in orders if (o["code"], o["vendor"]) == (invoice["code"], invoice["vendor"])]
        reasons = []
        delta = amount = None
        if len(matches) != 1:
            reasons.append("missing_order" if not matches else "multiple_orders")
        else:
            order = matches[0]
            amount = order["amount"]
            if calculate is not None:
                delta = calculate(invoice, matches)
            else:
                delta = invoice["billed"] - amount
                if spec["sign"] == SIGNS[1]:
                    delta = -delta
            if delta:
                reasons.append("amount_mismatch")
            if order["accepted"] is None or not order["receipt"]:
                reasons.append("missing_acceptance")
            elif order["accepted"] != amount:
                reasons.append("acceptance_mismatch")
        if counts[(invoice["vendor"], invoice["invoice"])] > 1:
            reasons.append("duplicate_invoice")
        rows.append({**invoice, "delta": delta, "amount": amount, "reasons": reasons,
                     "visible": bool(reasons) or spec["scope"] == "all"})
    return rows


def validate_invoice(spec, invoices, orders):
    """Independent known answers, including a holdout where invoice and PO differ."""
    expected = {"PO-001": ["duplicate_invoice"], "PO-008": ["amount_mismatch"],
                "PO-009": ["missing_acceptance"], "PO-010": [], "PO-011": ["duplicate_invoice"],
                "PO-014": []}
    rows = execute_invoice(spec, invoices, orders)
    checks = {}
    for row in rows:
        code = row["code"]
        delta = (80_000 if spec["sign"] == SIGNS[0] else -80_000) if code == "PO-008" else 0
        checks[code] = (row["reasons"] == expected.get(code) and row["delta"] == delta
                        and row["visible"] == (bool(expected.get(code)) or spec["scope"] == "all"))
    return {"passed": set(checks) == set(expected) and all(checks.values()), "checks": checks, "rows": rows}
