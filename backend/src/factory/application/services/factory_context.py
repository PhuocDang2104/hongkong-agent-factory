"""Bounded, read-only context shared by Pip and its Factory subgraph."""
import json
import re
from functools import lru_cache

from factory.domain.training_graph import MEANINGS
from factory.domain.retrieval import embedding, mask, text_tokens
from .skill_registry import DEPENDENCIES, dag_skills
from .workflow_assistant import mask as scrub


def protect(value: str) -> str:
    return mask(scrub(value))


def effort(text: str, size=0, *, initial=False) -> str:
    complex_goal = re.search(
        r"\b(parallel|song song|rank\w*|xep hang|score|cham diem|multi|nhanh|branches|cross.check|"
        r"dependencies|doi chieu|phe duyet|review gate|tao skill|custom skill|validation|kiem chung)\b",
        text_tokens(text))
    if size >= 8 or len(text) > 900 or complex_goal:
        return "high"
    # Only the first pass over a short brief qualifies. Critique keeps its full budget.
    return "low" if initial and len(text) <= 400 else "medium"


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

    available = dag_skills(input_reports)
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
            "available_skills": available, "dependencies": DEPENDENCIES,
            "library": recipes}
