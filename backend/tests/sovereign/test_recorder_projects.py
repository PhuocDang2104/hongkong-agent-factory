import json
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from factory.adapters.models import workflow_assistant
from factory.entrypoints.recorder import app, learning, projects
from factory.sovereign import builder


@pytest.fixture(autouse=True)
def catalog(monkeypatch):
    monkeypatch.setattr(learning, "catalog", lambda: {
        "tables": {"vendors": {"fields": ["supplier", "review"], "rows": [{"supplier": "private-value"}]}},
        "paths": []})


def step(key, kind, *parents, parameter="", rules=None):
    return dict(id=key, skill=kind, parents=list(parents), label="", parameter=parameter, rules=rules or [])


def tool(name, args):
    return {"status": "completed", "output": [{"type": "function_call", "name": name,
                                                "arguments": json.dumps(args)}]}


def test_pip_uses_factory_once_and_returns_the_verified_graph(monkeypatch):
    builds = []
    original = builder.build_graph

    def graph(*args, **kwargs):
        builds.append(kwargs["recording"])
        return original(*args, **kwargs)

    def answer(payload, timeout):
        assert payload["reasoning"]["effort"] == "medium" and payload["max_output_tokens"] == 8192
        assert "private-value" not in payload["input"]
        if payload["tools"][0]["name"] == "review_project":
            return tool("review_project", {"verdict": "pass", "issues": [], "question": ""})
        return tool("build_project", {
            "title": "Orders", "fields": [{"type": "text", "name": "PO"}], "layout": "Table",
            "goal": "Report", "reply": "Review the top five.", "lang": "en",
            "steps": [step("r", "operation"), step("u", "unique", "r"), step("l", "limit", "u", parameter="5"),
                      step("h", "hitl", "l"), step("out", "output", "h")]})

    assert "factory" in dict(projects.pip.get_subgraphs())
    monkeypatch.setattr(builder, "build_graph", graph)
    monkeypatch.setattr(workflow_assistant, "_response", answer)
    client = TestClient(app, headers={"X-Recorder-Session": str(uuid4())})
    body = {"project": str(uuid4()), "language": "en", "brief": "Review the first 5 unique POs"}
    endpoint = "/api/pa/learn/project"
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


def test_unavailable_skill_keeps_chat_editable(monkeypatch):
    def clarify(payload, timeout):
        return {"status": "completed", "output": [{"type": "message", "content": [
            {"type": "output_text", "text": "Can you use a local table?"}]}]}

    monkeypatch.setattr(workflow_assistant, "_response", clarify)
    client = TestClient(app, headers={"X-Recorder-Session": str(uuid4())})
    body = {"project": str(uuid4()), "language": "en", "brief": "Connect to the live supplier portal"}
    assert client.post("/api/pa/learn/project", json=body).json() == {"clarify": "Can you use a local table?"}


@pytest.mark.parametrize("reason", ["structure", "semantic"])
def test_repair_is_bounded_and_preserves_context(monkeypatch, reason):
    calls = []

    def respond(payload, timeout):
        name = payload["tools"][0]["name"]
        value = json.loads(payload["input"])
        assert "private-value" not in payload["input"] and "abc@sample.org" not in payload["input"]
        assert len(value["history"]) == 60 and value["memory_summary"] == "Use [email]"
        assert len(value["brief"]) == 12000
        calls.append(name)
        if name == "review_project":
            verdict = "revise" if calls.count(name) == 1 and reason == "semantic" else "pass"
            return tool(name, dict(verdict=verdict, issues=["Missing review"] if verdict == "revise" else [],
                                   question=""))
        assert payload["reasoning"]["effort"] == "high"
        rules = [dict(op="upper", value=""), dict(op="exclude", value="draft")]
        steps = [step("a", "rss"), step("b", "recipe", "a", parameter="Published", rules=rules)]
        if len(calls) == 1:
            steps.append(step("c", "output", "x" if reason == "structure" else "b"))
        else:
            assert value["critique"] and value["previous"]
            steps.extend([step("gate", "hitl", "b"), step("c", "output", "gate")])
        return tool(name, dict(title="Bulletins", fields=[dict(name="Title", type="text")], layout="Table",
                               goal="News", reply="Ready", lang="en", steps=steps))

    monkeypatch.setattr(workflow_assistant, "_response", respond)
    client = TestClient(app, headers={"X-Recorder-Session": str(uuid4())})
    body = dict(brief="x" * 12000, language="en", project=str(uuid4()), memory_summary="Use abc@sample.org",
                history=[{"role": "You", "text": "abc@sample.org"}] * 60)
    result = client.post("/api/pa/learn/project", json=body).json()
    assert result["review"]["attempts"] == 2
    assert result["created_skills"][0]["name"] == "Published"
    assert calls.count("build_project") == 2
    assert result["factory"]["graph"]["nodes"][1]["data"]["recipe"] == result["created_skills"][0]
    assert client.post("/api/pa/learn/project", json=body | {"brief": "x" * 12001}).status_code == 422


def test_dag_enforces_inputs_dependencies_and_recipe_reuse():
    from factory.application.services.factory_context import retrieve
    from factory.application.services.studio_dag import compile_plan
    saved = {"name": "Sort", "steps": [{"op": "sort"}]}
    context = retrieve("Xếp hạng nhà cung cấp theo cảm xúc", learning.catalog(), True, {"sort": saved})
    assert {"apify", "rankSuppliers", "verifyPosts", "postTone", "postBrief"} <= context["recommended"].keys()
    a, end = step("a", "rss"), step("out", "output", "b")
    for steps in [
        [a, step("b", "filter", "b", parameter="q"), end],
        [a, step("b", "limit", "a", parameter="101"), end],
        [a, step("b", "postBrief", "a"), end],
        [a, step("b", "rankCalls", "a"), end],
        [a, step("b", "apify", parameter="https://private.example"), end],
        [a, step("b", "merge", "a", "a"), end],
        [a, step("b", "recipe", "a", parameter="Delete", rules=[{"op": "shell"}]), end],
        [a, step("b", "recipe", "a", parameter="Sort", rules=[{"op": "upper"}]), end],
        [a, step("b", "saved", "a", parameter="unknown"), end],
        [step("b", "imageInput"), end],
        [a, step("b", "unique", "a"), step("other", "output", "b"), end],
    ]:
        with pytest.raises(ValueError):
            compile_plan(steps, context)
    for kind, param, rules in [("saved", "sort", []), ("recipe", "New sort", [{"op": "sort"}])]:
        compiled = compile_plan([a, step("b", kind, "a", parameter=param, rules=rules), end], context)
        assert not compiled["created"] and compiled["skills"] == ["rss", saved]


def test_pip_can_propose_a_reusable_transformation_on_a_visible_step(monkeypatch):
    def respond(payload, timeout):
        data = json.loads(payload["input"])
        assert data["memory_summary"] == "Use [email]" and len(data["recent_conversation"]) == 60
        assert "abc@sample.org" not in payload["input"]
        assert payload["reasoning"]["effort"] == "high" and payload["max_output_tokens"] == 4096
        assert any(t["name"] == "propose_text_skill" for t in payload["tools"])
        return tool("propose_text_skill", {"name_for_skill": "Clean Feed", "after": "rss",
                                           "rules": [{"op": "upper", "value": ""}, {"op": "sort", "value": ""}]})

    monkeypatch.setattr(workflow_assistant, "_response", respond)
    client = TestClient(app, headers={"X-Recorder-Session": str(uuid4())})
    payload = dict(goal="Read news", title="Daily News", fields=["Title"], lang="en", proactive=True,
                   prompt="Add a custom skill to uppercase then sort RSS entries",
                   memory_summary="Use abc@sample.org", history=[dict(role="You", text="A")] * 60,
                   canvas=dict(purpose="News", source="RSS", output="Rows", steps=["RSS", "Rows"],
                               links=[[1, 2]], ids=["rss", "output"]))
    result = client.post("/api/pa/learn/project/chat", json=payload)
    assert result.status_code == 200
    assert result.json()["edits"] == [{"op": "add_step", "target": "recipe", "after": "rss",
                                       "recipe": {"name": "Clean Feed", "steps": [{"op": "upper"}, {"op": "sort"}]}}]


def test_retrieval_follows_only_projected_policy_bindings():
    from factory.application.services.factory_context import retrieve

    scoped = learning.catalog()
    scoped["tables"]["vendors"]["binding"] = {"policies": ["P1"]}
    scoped.update(policies={"P1": {"en": "Check vendor status"}, "P2": {"en": "Restricted policy"}})
    knowledge = retrieve("vendors supplier review", scoped, True, {})
    assert knowledge["evidence"]["policy.P1"] == "Check vendor status"
    assert "Restricted policy" not in json.dumps(knowledge) and "private-value" not in json.dumps(knowledge)
