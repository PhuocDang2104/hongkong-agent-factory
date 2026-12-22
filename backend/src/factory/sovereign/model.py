import httpx

from factory.domain.errors import Rejected
from .knowledge_store import mask
from .model_config import MODEL


class Generation:
    def status(self):
        try:
            return httpx.get("http://gateway:8000/status", timeout=1, trust_env=False).raise_for_status().json()
        except httpx.HTTPError:
            return {"mode": "UNAVAILABLE", "model": MODEL}

    def summarize(self, kind):
        try:
            response = httpx.post("http://gateway:8000/normalize", json={"kind": kind},
                                  timeout=16, trust_env=False)
            data = response.raise_for_status().json()
            return data | {"summary": mask(data["summary"])}
        except httpx.HTTPError:
            raise Rejected("GENERATION_UNAVAILABLE", 503) from None
