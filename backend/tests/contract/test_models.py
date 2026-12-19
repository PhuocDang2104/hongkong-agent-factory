import asyncio
import json

import httpx
import pytest
from pydantic import ValidationError

from factory.adapters.models.providers import Provider
from factory.application.services.router import MODELS


@pytest.mark.parametrize("profile", ["openai", "deepseek"])
@pytest.mark.parametrize("level", ["fast", "complex"])
def test_provider_envelope_offline(profile, level):
    intent = {"dataset": "invoices", "days": 12, "brief": False, "bulk": False}
    model = MODELS[profile][level]

    def respond(request):
        body = json.loads(request.content)
        assert body["model"] == model
        assert request.method == "POST"
        text = json.dumps(intent)
        if profile == "openai":
            assert str(request.url) == "https://api.openai.com/v1/responses"
            assert body["store"] is False
            assert body["text"]["format"]["strict"] is True
            assert body["text"]["format"]["schema"]["additionalProperties"] is False
            assert body["max_output_tokens"] <= 850
            payload = {"status": "completed", "output": [{"content": [{"type": "output_text", "text": text}]}]}
        else:
            assert str(request.url) == "https://api.deepseek.com/chat/completions"
            assert body["response_format"]["type"] == "json_object"
            assert body["max_tokens"] <= 850
            payload = {"choices": [{"message": {"content": text}}]}
        return httpx.Response(200, json={**payload, "usage": {"total_tokens": 32}})

    provider = Provider(profile, "offline", transport=httpx.MockTransport(respond))
    answer, tokens = asyncio.run(provider.interpret(model, "overdue invoices after 12 days"))
    assert answer.model_dump() == intent and tokens == 32
    intent["approve"] = True
    with pytest.raises(ValidationError):
        asyncio.run(provider.interpret(model, "untrusted input"))
    with pytest.raises(ValueError, match="not allowed"):
        asyncio.run(provider.interpret("unknown", "out of profile"))
