import httpx

from factory.domain.errors import Rejected, require
from . import knowledge, examples
from .decision import normalize
from .knowledge_store import mask
from .model_config import ANCHORS, MODEL, POLICIES, TASKS


class Generation:
    def status(self):
        try:
            return httpx.get("http://gateway:8000/status", timeout=1, trust_env=False).raise_for_status().json()
        except httpx.HTTPError:
            return {"mode": "UNAVAILABLE", "model": MODEL}

    def summarize(self, kind, role="product_business", **facts):
        try:
            response = httpx.post("http://gateway:8000/normalize", json=dict(kind=kind, role=role, **facts),
                                  timeout=55, trust_env=False)
            data = response.raise_for_status().json()
            return {k: mask(v) if isinstance(v, str) else v for k, v in data.items()}
        except httpx.HTTPError:
            raise Rejected("GENERATION_UNAVAILABLE", 503) from None


def assist(db, gateway, query, action):
    from .acb_edition import EDITIONS

    require(db.can("generate") and not examples.no_llm(query), "LLM_FORBIDDEN")
    phrase = f" {normalize(mask(query))} "
    signals = [i for i, word in enumerate(ANCHORS) if f" {word} " in phrase][:12]
    if action == "personal_assistant":
        if not signals:
            return {"intent": "REVIEW", "summary": "Choose a task or describe a supported sample."}
        classified = gateway.summarize("web", "intent", signals=signals)
        kind = classified["intent"]
        if kind not in TASKS:
            return {"classification": classified, "summary": "Choose a task to clarify your intent."}
        return gateway.summarize(kind, action) | {"classification": classified}

    hits = knowledge.search(db.conn, db.scope, query, mode="graphrag", limit=30)
    codes = {}
    for hit in hits:
        code = (hit.get("record_key") or "").split(".")[0]
        if code in POLICIES and hit.get("source") == EDITIONS[POLICIES[code]["library"]][0]:
            codes.setdefault(code, hit["id"])
    requested = [code for code in POLICIES if f" {normalize(code)} " in phrase]
    require(codes and all(c in codes for c in requested), "NO_POLICY_REFERENCE", 404)
    order = list(dict.fromkeys(requested + list(codes)))[:8]
    answer = gateway.summarize("documents", action, codes=order, signals=signals)
    return answer | {"references": {code: codes[code] for code in answer["sources"]}}
