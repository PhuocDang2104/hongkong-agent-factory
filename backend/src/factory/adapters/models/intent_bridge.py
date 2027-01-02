"""Contract with the bank's internal IntentBridge bridge, independent of vendor SDK versions."""

import httpx
from pydantic import BaseModel, ConfigDict

from factory.application.ports.intent import Intent, IntentUnavailable
from factory.application.services.privacy import protect_text


class Classification(BaseModel):
    model_config = ConfigDict(extra="forbid")
    intent: Intent


class IntentBridge:
    def __init__(self, url: str, token: str, transport=None):
        self.url = url
        self.token = token
        self.transport = transport

    async def classify(self, text: str) -> Intent:
        try:
            async with httpx.AsyncClient(
                transport=self.transport, timeout=3, follow_redirects=False, trust_env=False
            ) as client:
                result = await client.post(
                    self.url, headers={"Authorization": f"Bearer {self.token}"}, json={"text": protect_text(text)}
                )
                result.raise_for_status()
                return Classification.model_validate_json(result.content).intent
        except (httpx.HTTPError, ValueError):
            raise IntentUnavailable from None
