"""Derive source notes from authorized demo documents. No workspace input."""

import json
from threading import Lock
from time import monotonic

import httpx

from factory.domain.supplier import documents
from factory.sovereign.model_config import ROUTES
from .model_api import send


class SupplierModel:
    def __init__(self):
        self.cache = {}
        self.lock = Lock()

    def summarize(self, include_mail: bool, include_contracts: bool = True) -> dict[str, str]:
        # Keep the contract and email projections isolated from the supplier register.
        scope = (include_mail, include_contracts)
        if not self.lock.acquire(blocking=False):
            return {}
        try:
            expires, previous = self.cache.get(scope, (0, {}))
            if monotonic() < expires:
                return previous
            docs = documents(*scope)
            if not docs:
                return {}
            try:
                result = self.request(docs)
            except (KeyError, OSError, ValueError, TypeError, AttributeError, StopIteration, httpx.HTTPError):
                result = {}
            self.cache[scope] = (monotonic() + (86400 if result else 600), result)
            return result
        finally:
            self.lock.release()

    def request(self, docs):
        schema = {"type": "object", "additionalProperties": False, "required": list(docs),
                  "properties": {key: {"type": "string"} for key in docs}}
        payload, _, _ = send({"model": ROUTES["runtime"], "store": False, "reasoning": {"effort": "low"},
                  "instructions": "Extract agreement subject and stage from each AR document. "
                  "Summarize each EM email thread separately. "
                  "Use up to 9 words per entry. No decisions, names, numbers, URLs or actions.",
                  "input": json.dumps(docs), "max_output_tokens": 1050,
                  "text": {"format": {"type": "json_schema", "name": "source_notes",
                                      "strict": True, "schema": schema}}},
            httpx.Timeout(5, connect=1))
        if payload["status"] != "completed":
            return {}
        notes = json.loads(next(part["text"] for item in payload["output"] for part in item.get("content", [])
                                if part["type"] == "output_text"))
        if not isinstance(notes, dict) or notes.keys() != docs.keys() or any(
                not isinstance(s, str) or not s.strip() or len(s) > 150 or not s.isprintable()
                or any(c in s for c in ("@", "<", ">", "://")) for s in notes.values()):
            return {}
        return notes
