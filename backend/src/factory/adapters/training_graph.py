"""Two fixed reads only. The model process cannot reach the Enterprise socket."""
from time import monotonic, sleep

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
        # A slow upstream read can return 503 during a rollout. Retry this read only,
        # once within a shared deadline. Never substitute an older catalog for approval.
        end = monotonic() + 15
        for attempt in range(2):
            try:
                response = httpx.get("http://pa_graph:8000/catalog", timeout=max(1, end - monotonic()), trust_env=False)
                response.raise_for_status()
                return response.json()
            except (httpx.TimeoutException, httpx.NetworkError, httpx.HTTPStatusError) as exc:
                if isinstance(exc, httpx.HTTPStatusError) and exc.response.status_code not in (502, 503, 504):
                    raise
                if attempt or end - monotonic() < 2:
                    raise
                sleep(0.25)
        raise RuntimeError("GRAPH_UNAVAILABLE")
