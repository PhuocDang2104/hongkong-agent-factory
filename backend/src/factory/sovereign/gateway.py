"""Only this process has egress and a provider credential. No free text crosses its boundary."""

import json
from time import monotonic
from typing import Literal

import httpx
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from factory.domain.workflow import digest
from factory.settings import secret
from factory.sovereign.model_config import MODEL

app = FastAPI(openapi_url=None)
TASKS = {
    "web": "Monitor synthetic hospital robotics news, verify sources and draft a digest for approval.",
    "tracker": "Reconcile synthetic procurement cases with current supplier and risk assessments.",
    "nudger": "Draft a synthetic internal follow-up for delayed cases. A human approves each draft.",
    "documents": "Compare fictional documents to a checklist. Report gaps for manual review.",
}


class Request(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: Literal["web", "tracker", "nudger", "documents"]


class Copy(BaseModel):
    model_config = ConfigDict(extra="forbid")
    summary: str = Field(min_length=1, max_length=360)


@app.get("/status")
def status():
    return {"mode": "LIVE" if secret("OPENAI_API_KEY") else "UNAVAILABLE", "model": MODEL}


@app.post("/normalize")
def normalize(request: Request):
    key = secret("OPENAI_API_KEY")
    if not key:
        raise HTTPException(503, "UNAVAILABLE")
    started = monotonic()
    try:
        response = httpx.post(
            "https://api.openai.com/v1/responses", timeout=12, trust_env=False,
            headers={"Authorization": "Bearer " + key},
            json={"model": MODEL, "store": False, "max_output_tokens": 100,
                  "reasoning": {"effort": "none"},
                  "instructions": "Paraphrase this demo objective in one sentence, under 240 characters.",
                  "input": TASKS[request.kind],
                  "text": {"format": {"type": "json_schema", "name": "objective", "strict": True,
                                      "schema": {"type": "object", "properties": {"summary": {"type": "string"}},
                                                 "required": ["summary"], "additionalProperties": False}}}},
        )
        response.raise_for_status()
        data = response.json()
        content = next(c["text"] for m in data["output"] for c in m.get("content", [])
                       if c["type"] == "output_text")
        summary = Copy.model_validate(json.loads(content)).summary
        return {"mode": "LIVE", "model": MODEL, "summary": summary,
                "request_id": digest(response.headers["x-request-id"])[:16],
                "latency_ms": round((monotonic() - started) * 1000),
                "tokens": int(data["usage"]["total_tokens"]), "cost": None}
    except Exception as error:
        status = error.response.status_code if isinstance(error, httpx.HTTPStatusError) else None
        print("Generation failed", type(error).__name__, status)
        raise HTTPException(503, "GENERATION_FAILED") from None
