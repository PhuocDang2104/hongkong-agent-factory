"""Bounded, read-only context shared by Pip and its Factory subgraph."""
import json
import re
from functools import lru_cache

from factory.domain.training_graph import MEANINGS
from factory.domain.retrieval import embedding, mask, text_tokens
from .discovery import SKILL_GUIDE
from .workflow_assistant import mask as scrub


def protect(value: str) -> str:
    return mask(scrub(value))


def effort(text: str, size=0) -> str:
    complex_goal = re.search(
        r"\b(parallel|song song|rank\w*|xep hang|score|cham diem|multi|nhanh|branches|cross.check|"
        r"dependencies|doi chieu|phe duyet|review gate|tao skill|custom skill|validation|kiem chung)\b",
        text_tokens(text))
    return "high" if size >= 8 or len(text) > 900 or complex_goal else "medium"


# Virtual capabilities compile to existing sandbox operators with fixed parameters.
MODES = {
    "recordings": ("operation", "@library", "my synthetic call library, recording IDs"),
    "transcribe": ("stt", "@recordings", "VNPT SmartVoice for recording IDs, returns calls keyed by ID"),
    "postBrief": ("documentSummary", "@posts", "VNPT Summary per supplier post, preserve source key"),
    "postTone": ("sentiment", "@posts", "VNPT Sentiment per supplier post"),
    "verifyPosts": ("merge", "@verify-posts", "validate supplier post IDs and source links"),
    "callBrief": ("conversationSummary", "@calls", "VNPT Summary per call, preserve ID"),
    "callTone": ("sentiment", "@calls", "VNPT Sentiment per call"),
    "coaching": ("merge", "@rubric", "acknowledgement, ownership, deadline, confirmation per call"),
    "verifyCalls": ("merge", "@verify-calls", "validate transcript, recording ID and format. Reject conflicts. rankCalls cross-checks coaching against verified transcript"),
    "rankSuppliers": ("merge", "@pulse", "keyed join by post path. Group by supplier. 50 + 50*(positive-negative)/(n+2), linked mentions"),
    "rankCalls": ("merge", "@call-rank", "keyed join by call ID, 25 per coaching check, rank 0–100 and suggest practice"),
}
DEPENDENCIES = {
    "rankSuppliers": ["postBrief", "postTone", "verifyPosts"],
    "rankCalls": ["callBrief", "callTone", "verifyCalls", "coaching"],
    "postBrief": ["apify"], "postTone": ["apify"], "verifyPosts": ["apify"],
    "callBrief": ["transcribe"], "callTone": ["transcribe"], "verifyCalls": ["transcribe"],
    "coaching": ["transcribe"], "transcribe": ["recordings"],
    "model": ["analyze"], "textInput": ["tableReport"], "imageInput": ["tableReport"],
}
COMMON = {"operation": "Manual data entry from spec.fields. Built-in Table/Board, search, CSV button and "
                       "Run summary of record count, number totals and status counts. Connect directly to output.",
          "output": "single terminal",
          "recipe": "ordered line rules. clean removes #, upper/lower, unique, sort, keep/exclude, limit and email",
          "saved": "existing scoped line transformation"}
NOTES = {
    "studio.sourcing": "Supplier mentions are synthetic public snapshots. Check the source before acting. "
                       "Supplier Pulse scores sentiment, never eligibility or credit.",
    "studio.calls": "Personal coaching uses only assigned synthetic recordings. Score observable actions, "
                    "not customer sentiment or employee eligibility. Each of the four actions is worth 25.",
    "studio.review": "A hold needs a person's approval. Declining stops the attempt. Revise before a new run.",
    "studio.files": "Review extracted text before processing. Reports include evidence snippets. No real uploads.",
    "studio.delivery": "Draft and preview only. No live delivery, signature, external account or arbitrary URL.",
}
ALIASES = {
    "nha cung cap": "supplier", "bai dang": "post", "mang xa hoi": "social",
    "phe duyet": "approval", "duyet": "approval", "cuoc goi": "call", "ghi am": "recordings",
    "cam xuc": "sentiment", "tom tat": "summary", "ban ghi": "recordings", "xep hang": "rank",
    "cham diem": "score", "trung lap": "duplicate", "hoa don": "invoice", "anh": "image",
    "bao gia": "quotes", "dao tao": "coaching", "tong hop": "summary", "nhac viec": "follow up",
    "loai trung": "unique", "van ban": "text", "goi thau": "tender", "kiem tra": "validate",
    "danh gia": "review", "loc": "filter", "gioi han": "limit", "nguon": "source", "bang": "table",
}


def concepts(value):
    text = " " + text_tokens(value) + " "
    for phrase, en in ALIASES.items():
        text = text.replace(" " + phrase + " ", " " + en + " ")
    return text.strip()


@lru_cache(maxsize=128)
def vector(text):
    return json.loads(embedding(text))


def retrieve(brief, catalog, input_reports, recipes, language="en"):
    """Rank permission-filtered material first. The public graph supplies schema, never rows."""
    query = concepts(brief)
    q = json.loads(embedding(query))
    tokens = set(query.split())

    def rank(item):
        name, doc = item
        terms = concepts(name + " " + doc)
        lexical = len(tokens.intersection(terms.split()))
        similarity = sum(x * y for x, y in zip(q, vector(terms)))
        return lexical + similarity + 2 * (name.lower() in tokens)

    def top(docs, n):
        return dict(sorted(docs.items(), key=rank, reverse=True)[:n])

    available = SKILL_GUIDE | {"unique": "dedup by stable post path or call ID for typed inputs, otherwise by normalized line"} | {k: v[2] for k, v in MODES.items()}
    if not input_reports:
        for key in ("textInput", "imageInput", "tableReport"):
            available.pop(key)
    if input_reports:
        available["tableReport"] = ("Manual Run chooses ONE allowed input per run, image PNG/JPEG or text/CSV. "
                                    "Review text first. Return up to 20 rows in source order. Verbatim cells, "
                                    "empty when unavailable, one 180-character source excerpt per row, summary.")
    available.update({
        "apify": "board: Case | Reference | Status | Days | Title | Task | Source. "
                 "x/facebook/linkedin/social: keyed supplier post snapshots",
        "merge": "concatenate input lines preserving order and evidence. Reusable in separate graph nodes",
        "hitl": "human inspects incoming rows. Approval passes rows on. Decline blocks all output for revision",
        "filter": "After Apify board, Due this week compares the status column. Otherwise match any comma-separated substring ignoring case and accents",
    })
    selected = top(available, 12)
    # Include dependency closure in the detailed shortlist, without hiding the long tail.
    todo = list(selected)
    while todo:
        for dep in DEPENDENCIES.get(todo.pop(), []):
            if dep in available and dep not in selected:
                selected[dep] = available[dep]
                todo.append(dep)
    docs = NOTES | {"register." + key: MEANINGS.get(key, "") + " Fields: " + ", ".join(table["fields"])
                    for key, table in catalog["tables"].items()}
    # Only bindings returned by GraphCatalog are eligible. No role or document supplied by the browser.
    policies = catalog.get("policies", {})
    bindings = {name: table.get("binding", {}).get("policies", []) for name, table in catalog["tables"].items()}
    docs.update({"policy." + code: protect(policies[code][language])[:480]
                 for code in sorted({code for keys in bindings.values() for code in keys}) if code in policies})
    evidence = top(docs, 4)
    registers = {k.removeprefix("register.") for k in evidence if k.startswith("register.")}
    linked = {code for name in registers for code in bindings[name]}
    evidence.update(top({key: doc for key, doc in docs.items()
                         if key.startswith("policy.") and key[7:] in linked}, 2))
    links = [[p["from"], p["key"], p["to"]] for p in catalog["paths"]
             if {p["from"], p["to"]} <= registers]
    return {"evidence": evidence, "relations": links, "edition": catalog.get("source", "training"), "recommended": selected,
            "available_skills": COMMON | available, "dependencies": DEPENDENCIES,
            "library": recipes}
