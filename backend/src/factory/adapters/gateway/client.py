import httpx
from factory.adapters.models.providers import Intent
from factory.application.services.privacy import protect_text


class ModelClient:
    def __init__(self, profile):
        self.profile = profile

    def interpret(self, purpose, text):
        if self.profile == "rules":
            return {}
        if self.profile not in {"qwen", "deepseek"} or purpose not in {"ask", "build"}:
            raise ValueError("Model route disabled")
        result = httpx.post(
            "http://gateway:8000/interpret",
            json={"purpose": purpose, "text": protect_text(text)}, timeout=18, trust_env=False,
        )
        result.raise_for_status()
        return Intent.model_validate_json(result.content).model_dump()
