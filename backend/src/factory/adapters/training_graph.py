"""Two fixed reads only. The model process cannot reach the Enterprise socket."""
import httpx

from factory.domain.training_graph import EDITION, project


def query_graph() -> dict:
    with httpx.Client(transport=httpx.HTTPTransport(uds="/run/edition/web.sock"),
                      base_url="http://localhost:8080/api/v1/", timeout=6, trust_env=False) as client:
        sources = client.get("graph", params={"kind": "Source", "q": EDITION, "limit": 200})
        sources.raise_for_status()
        registry = client.get("graph", params={"kind": "Skill,Tool", "limit": 200})
        registry.raise_for_status()
        return project(sources.json(), registry.json())


class GraphCatalog:
    def current(self) -> dict:
        response = httpx.get("http://pa_graph:8000/catalog", timeout=14, trust_env=False)
        response.raise_for_status()
        return response.json()
