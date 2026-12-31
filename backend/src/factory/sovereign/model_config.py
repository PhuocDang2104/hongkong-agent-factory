"""Provider routing is server-owned. Caller input cannot select an arbitrary model."""

from factory.adapters.models.model_api import configured, profiles
from factory.bfsi import LIBRARIES
from .decision import PROTOTYPES, normalize

MODEL, LUNA, DOCUMENT = profiles()
PIP_MODEL = MODEL if MODEL.startswith(("gpt-", "kimi-")) else LUNA
ROUTES = {
    "personal_assistant": LUNA,
    "intent": LUNA,
    "product_business": MODEL,
    "architecture": MODEL,
    "decision_support": MODEL,
    "engineering": MODEL,
    "complex_code": MODEL,
    "quality_risk": MODEL,
    "document": DOCUMENT,
    "graphrag": MODEL,
    "runtime": LUNA,
    "embedding": "text-embedding-v4" if configured("QWEN_API_KEY") else "text-embedding-3-large",
}
TASKS = {
    "ledger": "Match a synthetic invoice to one PO and flag differences. Do not issue a payment or send mail.",
    "web": "Monitor synthetic hospital robotics news, verify sources and draft a digest for approval.",
    "tracker": "Reconcile synthetic procurement cases with current supplier and risk assessments.",
    "nudger": "Draft a synthetic internal follow-up for delayed cases. A human approves each draft.",
    "documents": "Compare fictional documents to a checklist. Report gaps for manual review.",
}
POLICIES = {row["code"]: row | {"library": role} for role, library in LIBRARIES.items()
            for row in library()["policies"]}
ANCHORS = sorted({word for words in PROTOTYPES.values() for word in words} | {
    normalize(term) for row in POLICIES.values()
    for term in [row["code"], row["title"], row["en"], *row["terms"].split(",")]
})
