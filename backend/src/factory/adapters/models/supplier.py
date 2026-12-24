"""Optional OpenAI substitute for VNPT extraction and summaries. No workspace input."""

import json
from threading import Lock
from time import monotonic

import httpx

from factory.domain.supplier import documents
from factory.settings import secret


class OpenAISupplier:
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
        response = httpx.post(
            "https://api.openai.com/v1/responses", timeout=httpx.Timeout(5, connect=1), trust_env=False,
            headers={"Authorization": "Bearer " + secret("OPENAI_API_KEY")},
            json={"model": "gpt-6-luna", "store": False, "reasoning": {"effort": "low"},
                  "instructions": "Extract agreement subject and stage from each AR document. "
                  "Summarize each EM email thread separately. "
                  "Use up to 9 words per entry. No decisions, names, numbers, URLs or actions.",
                  "input": json.dumps(docs), "max_output_tokens": 1050,
                  "text": {"format": {"type": "json_schema", "name": "source_notes",
                                      "strict": True, "schema": schema}}})
        response.raise_for_status()
        payload = response.json()
        if payload["status"] != "completed":
            return {}
        notes = json.loads(next(part["text"] for item in payload["output"] for part in item.get("content", [])
                                if part["type"] == "output_text"))
        if not isinstance(notes, dict) or notes.keys() != docs.keys() or any(
                not isinstance(s, str) or not s.strip() or len(s) > 150 or not s.isprintable()
                or any(c in s for c in ("@", "<", ">", "://")) for s in notes.values()):
            return {}
        return notes
