"""Small versioned classifiers and ordered business rules. No model gateways or I/O."""

import re
import unicodedata
from dataclasses import dataclass


@dataclass(frozen=True)
class DecisionModel:
    name: str
    version: int
    # Predicate name, output, audit reason. First confirmed match wins.
    table: tuple[tuple[str, str, str], ...] = ()

    def evaluate(self, facts: dict, evidence_refs) -> dict:
        refs = list(dict.fromkeys(
            ref for ref in evidence_refs if isinstance(ref, str) and ref.strip()
        )) if isinstance(evidence_refs, (list, tuple)) else []
        decision, reason = "REVIEW", "MISSING_EVIDENCE"
        if refs:
            for key, output, code in self.table:
                if facts.get(key) is True:
                    decision, reason = output, code
                    break
        return {
            "decision": decision,
            "reason_code": reason,
            "evidence_refs": refs,
            "model_version": f"{self.name}@{self.version}",
        }


def gate(name: str, passed: bool | None, refs: list[str], reason_code="") -> dict:
    """Missing or unverified inputs can never grant an operation."""
    return DecisionModel(name, 1, (
        ("pass", "ALLOW", reason_code or "POLICY_CONFIRMED"),
        ("fail", "BLOCK", reason_code or "POLICY_DENIED"),
    )).evaluate({"pass": passed is True, "fail": passed is False}, refs)


def normalize(text: str) -> str:
    folded = unicodedata.normalize("NFKD", text.casefold().replace("đ", "d"))
    return " ".join(re.findall(r"[a-z0-9]+", "".join(c for c in folded if not unicodedata.combining(c))))


LEDGER = DecisionModel("ledger.reconcile", 1, (
    ("duplicate", "DUPLICATE", "INVOICE_ALREADY_POSTED"),
    ("missing", "MISSING", "PO_NOT_UNIQUE"),
    ("balanced", "MATCH", "TOTALS_EQUAL"),
    ("difference", "REVIEW", "AMOUNT_MISMATCH"),
))


# Multi-token anchors carry more weight. A tie or a low score asks for a choice in Query.
PROTOTYPES = {
    "ledger": ("ledger", "doi soat hoa don", "doi chieu hoa don", "hoa don voi po",
               "invoice reconciliation", "reconcile invoices", "reconcile invoice", "invoice against",
               "invoice to po", "invoice and purchase order", "invoice and po",
               "invoice minus po", "po minus invoice"),
    "web": ("web knowledge monitor", "robot benh vien", "hospital robot", "ban tin",
            "web", "rss", "website", "websites", "tin moi", "digest", "news", "theo doi tin"),
    "tracker": ("supplier status tracker", "supplier", "procurement", "ariba", "trinh ky",
                "nha cung cap", "hop dong", "contract", "contracts", "risk", "tracker"),
    "nudger": ("next step nudger", "nhac sau", "nhac lai", "email nhac", "waiting days",
               "nhac viec", "reminder", "nudger", "follow up", "remind"),
    "documents": ("trade finance", "documents", "document", "checklist", "invoice", "invoices",
                  "ocr", "chung tu", "hoa don", "tai tro thuong mai", "scan to text"),
}


def classify(query: str) -> dict:
    phrase = f" {normalize(query)} "
    scores = {
        kind: sum(len(anchor.split()) for anchor in anchors if f" {anchor} " in phrase)
        for kind, anchors in PROTOTYPES.items()
    }
    ranked = sorted(scores, key=scores.get, reverse=True)
    clear = scores[ranked[0]] > scores[ranked[1]]
    model = DecisionModel("intent.lexical", 1, (
        ("selected", ranked[0], "INTENT_MATCH"),
        ("uncertain", "REVIEW", "AMBIGUOUS_INTENT"),
    ))
    return model.evaluate({"selected": clear, "uncertain": True}, ["query:local"] if query.strip() else [])


SUPPLIER = DecisionModel("supplier.status", 3, (
    ("closed", "CLOSED", "SIGNED_OR_CANCELLED"),
    ("blocked", "BLOCKED", "HOLD_OR_DECLINED"),
    ("inactive", "BLOCKED", "SUPPLIER_INACTIVE"),
    ("invalid", "REVIEW", "SOURCE_UNVERIFIED"),
    ("observed", "REVIEW", "RULES_UNCONFIRMED"),
    ("unclear", "REVIEW", "RISK_OUTCOME_UNKNOWN"),
    ("waiting", "WAITING", "RISK_GATE_OPEN"),
    ("ready", "READY_TO_SIGN", "ALL_GATES_VERIFIED"),
    ("other", "REVIEW", "CONTRACT_NOT_READY"),
))

NUDGE = DecisionModel("reminder.eligibility", 2, (
    ("unverified", "REVIEW", "REMINDER_UNVERIFIED"),
    ("new_reply", "SKIP", "RESPONSE_RECEIVED"),
    ("too_early", "SKIP", "WAIT_THRESHOLD"),
    ("recent", "SKIP", "CONTACT_COOLDOWN"),
    ("eligible", "DRAFT", "REMINDER_DUE"),
))

ARTICLE = DecisionModel("article.change", 2, (
    ("untrusted", "REVIEW", "SOURCE_UNVERIFIED"),
    ("same", "NO_CHANGE", "CONTENT_IDENTICAL"),
    ("conflict", "REVIEW", "CONFLICTING_CLAIMS"),
    ("copy", "DUPLICATE", "SYNDICATED_EVENT"),
    ("changed", "UPDATED", "CONTENT_CHANGED"),
    ("verified", "NEW", "NEW_EVENT"),
))

DOCUMENT = DecisionModel("document.checklist", 1, (
    ("read", "OBSERVED", "READ_ONLY"),
    ("unverified", "REVIEW", "SOURCE_UNVERIFIED"),
    ("missing", "REQUEST", "MISSING_DOCUMENT"),
    ("complete", "HANDOFF", "CHECKLIST_COMPLETE"),
))
