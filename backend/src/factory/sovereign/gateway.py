"""Only this service has provider credentials. Reconstruct inputs from synthetic fixtures."""
import base64
import json
from time import monotonic
from typing import Literal

import httpx
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from factory.acb_publication import pdf
from factory.domain.workflow import digest
from factory.settings import secret
from .model_config import ANCHORS, MODEL, POLICIES, ROUTES, TASKS

app = FastAPI(openapi_url=None)
FIELDS = {
    "product_business": {"summary": "One sentence on the requested objective, under 240 characters."},
    "architecture": {"architecture": "Propose source, processing and output boundaries.",
                     "decision_support": "Explain a safe choice of reuse vs composition and review gates."},
    "engineering": {"engineering": "Describe implementation steps and data contracts.",
                    "complex_code": "Give short illustrative Python for a pure validation function. No I/O."},
    "quality_risk": {"quality_risk": "Identify a concrete risk and a negative test. Never approve."},
    "runtime": {"summary": "Explain the supplied run counts. Suggest a human check. Never claim delivery."},
    "personal_assistant": {"summary": "Explain the task in Vietnamese and suggest a next step."},
    "document": {"summary": "Read the attached sample PDF. Extract its policy code and key control."},
    "graphrag": {"summary": "Explain the best matching supplied control in Vietnamese. Cite its code."},
}


class Request(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    kind: Literal["web", "tracker", "nudger", "documents", "ledger"]
    role: Literal["product_business", "architecture", "engineering", "quality_risk",
                  "runtime", "personal_assistant", "intent", "document", "graphrag"] = "product_business"
    signals: list[int] = Field(default_factory=list, max_length=12)
    codes: list[str] = Field(default_factory=list, max_length=8)
    rows: int = Field(default=0, ge=0, le=100000)
    drafts: int = Field(default=0, ge=0, le=100000)


@app.get("/status")
def status():
    return {"mode": "LIVE" if secret("OPENAI_API_KEY") else "UNAVAILABLE", "model": MODEL, "routes": ROUTES}


def call(path, *, request_timeout=25, **payload):
    key = secret("OPENAI_API_KEY")
    if not key:
        raise HTTPException(503, "UNAVAILABLE")
    response = httpx.post("https://api.openai.com/v1/" + path, timeout=request_timeout, trust_env=False,
                          headers={"Authorization": "Bearer " + key}, json=payload)
    response.raise_for_status()
    data = response.json()
    return data, {"model": payload["model"], "request_id": digest(response.headers["x-request-id"])[:16],
                  "tokens": int(data["usage"]["total_tokens"])}


def rank(topic, codes):
    # Compare in the provider vector space only. Never mix these vectors into the local 256d index.
    texts = [topic] + [POLICIES[c]["english"] for c in codes]
    data, usage = call("embeddings", model=ROUTES["embedding"], input=texts, encoding_format="float")
    vectors = {item["index"]: item["embedding"] for item in data["data"]}
    scores = {code: sum(x*y for x, y in zip(vectors[0], vectors[i], strict=True))
              for i, code in enumerate(codes, 1)}
    return sorted(codes, key=scores.get, reverse=True)[:3], usage


def generate(request):
    role = request.role
    model = ROUTES[role]
    content = TASKS[request.kind]
    fields = FIELDS.get(role, {})
    meta = {}
    if role == "intent":
        fields = {"intent": "web = news or RSS. tracker = procurement, contracts or supplier risk. "
                            "ledger = reconcile invoices with purchase orders and report differences. "
                            "documents = OCR, checklist or invoice extraction. nudger = reminders. "
                            "Use REVIEW only for unknown or ambiguous terms."}
        content = "Recognized terms: " + ", ".join(ANCHORS[i] for i in request.signals)
    elif role == "runtime":
        content += f" Result rows: {request.rows}. Pending drafts: {request.drafts}."
    elif role == "document":
        code = request.codes[0]
        encoded = base64.b64encode(pdf(POLICIES[code])).decode("ascii")
        content = [{"role": "user", "content": [
            {"type": "input_file", "filename": code + ".pdf", "file_data": "data:application/pdf;base64," + encoded},
            {"type": "input_text", "text": content}]}]
        meta["sources"] = [code]
    elif role == "graphrag":
        topic = ", ".join(ANCHORS[i] for i in request.signals) or POLICIES[request.codes[0]]["title"]
        codes, usage = rank(topic, request.codes)
        exact = [c for c in request.codes if c.lower().replace("-", " ") in topic.split(", ")]
        codes = list(dict.fromkeys(exact + codes))[:3]
        meta.update(sources=codes, embedding=usage)
        content = "Explain " + codes[0] + " for " + topic + "\n" + "\n".join(
            c + ": " + POLICIES[c]["rule"] for c in codes)
    properties = {name: {"type": "string", "description": desc} for name, desc in fields.items()}
    if role == "intent":
        properties["intent"]["enum"] = [*TASKS, "REVIEW"]
    schema = {"type": "object", "properties": properties, "required": list(fields), "additionalProperties": False}
    data, usage = call("responses", model=model, store=False, input=content,
                       instructions="Use only supplied synthetic facts. Keep each field under 360 characters.",
                       reasoning={"effort": "low" if model == MODEL else "none"},
                       max_output_tokens=1800 if model == MODEL else 420,
                       text={"format": {"type": "json_schema", "name": role, "strict": True, "schema": schema}})
    if data["status"] != "completed":
        raise ValueError("INCOMPLETE")
    body = next(c["text"] for m in data["output"] for c in m.get("content", []) if c["type"] == "output_text")
    values = json.loads(body)
    if set(values) != set(fields) or any(not isinstance(v, str) or not v.strip() or len(v) > 1200
                                         for v in values.values()):
        raise ValueError("INVALID_OUTPUT")
    return {"mode": "LIVE", "role": role, "cost": None, **usage, **meta, **values}


@app.post("/normalize")
def normalize(request: Request):
    if (any(i < 0 or i >= len(ANCHORS) for i in request.signals)
            or any(code not in POLICIES for code in request.codes)
            or (request.role in ("document", "graphrag") and not request.codes)
            or (request.role == "intent" and not request.signals)):
        raise HTTPException(422, "INVALID_REFERENCE")
    started = monotonic()
    try:
        return generate(request) | {"latency_ms": round((monotonic() - started) * 1000)}
    except HTTPException:
        raise
    except Exception as error:
        status = error.response.status_code if isinstance(error, httpx.HTTPStatusError) else None
        print("Generation failed", type(error).__name__, status)
        raise HTTPException(503, "GENERATION_FAILED") from None
