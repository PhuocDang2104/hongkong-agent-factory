import json
from uuid import uuid4

from fastapi.testclient import TestClient

from factory.adapters.models import workflow_assistant
from factory.entrypoints.recorder import app, learning
from factory.sovereign import builder


def test_pip_uses_factory_once_and_returns_the_verified_graph(monkeypatch, assessed):
    builds = []
    original = builder.build_graph

    def graph(*args, **kwargs):
        builds.append(kwargs["recording"])
        return original(*args, **kwargs)

    def answer(payload, timeout):
        assert payload["tools"][0]["name"] == "build_project"
        args = {"title": "Orders", "fields": [{"type": "text", "name": "PO"}], "layout": "Table",
                "goal": "Report", "skills": ["unique", "limit", "hitl"], "reply": "Review the top five.",
                "keywords": "", "limit": "5", "lang": "en"}
        return {"status": "completed", "output": [{"type": "function_call", "name": "build_project",
                                                    "arguments": json.dumps(args)}]}

    monkeypatch.setattr(builder, "build_graph", graph)
    monkeypatch.setattr(learning, "catalog", lambda: {"skills": {}, "tables": {}, "paths": []})
    monkeypatch.setattr(workflow_assistant, "_response", answer)
    client = TestClient(app, headers={"X-Recorder-Session": str(uuid4())})
    body = {"project": str(uuid4()), "language": "en", "brief": "Review the first 5 unique POs"}
    endpoint = "/api/pa/learn/project"
    assert client.post(endpoint, json=body).status_code == 422 and not builds
    preview = client.post(endpoint + "/preview", json={"language": "en", "brief": body["brief"],
                          "assessment": assessed(client, body["brief"])}).json()
    body["ticket"] = preview["ticket"]
    result = client.post(endpoint, json=body).json()
    assert client.post(endpoint, json=body).json() == result
    assert len(builds) == 1
    job = builds[0]
    assert job.phase == "TESTED" and job.artifacts["Theo"]["value"]["passed"]
    assert job.artifacts["Zara"]["value"]["decision"] == "ALLOW" and "Jude" not in job.artifacts
    assert result["factory"]["graph"] == job.artifacts["Nova"]["value"]
    assert result["factory"]["digest"] == job.compiled["digest"]
    assert [n["data"]["skill"] for n in result["factory"]["graph"]["nodes"]] == [
        "operation", "unique", "limit", "hitl", "output"]
    assert result["factory"]["graph"]["nodes"][2]["data"]["text"] == "5"
    assert client.post(endpoint, json=body | {"brief": "  "}).status_code == 422


def test_unavailable_skill_keeps_chat_editable(monkeypatch, assessed):
    def clarify(payload, timeout):
        return {"status": "completed", "output": [{"type": "message", "content": [
            {"type": "output_text", "text": "Can you use a local table?"}]}]}

    monkeypatch.setattr(learning, "catalog", lambda: {"skills": {}, "tables": {}, "paths": []})
    monkeypatch.setattr(workflow_assistant, "_response", clarify)
    client = TestClient(app, headers={"X-Recorder-Session": str(uuid4())})
    brief = "Connect to the live supplier portal"
    body = {"language": "en", "brief": brief, "assessment": assessed(client, brief)}
    assert client.post("/api/pa/learn/project/preview", json=body).json() == {"clarify": "Can you use a local table?"}
