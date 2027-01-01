"""A Studio critic must make one unambiguous decision before any draft can advance."""
import json

import httpx
import pytest

from factory.adapters.models import model_api
from factory.adapters.models.discovery import REVIEW, build_tool, project_result
from factory.adapters.models.output_schema import InvalidModelOutput
from factory.adapters.models.workflow_assistant import WorkflowAdvisor
from factory.application.ports.planning_errors import InvalidModelOutput as InvalidPlan, PlanningTimeout

PASS = {"verdict": "pass", "issues": [], "question": ""}
REVISE = {"verdict": "revise", "issues": ["Restore the requested approval."], "question": ""}
CLARIFY = {"verdict": "clarify", "issues": [], "question": "Who should review the result?"}


def test_empty_fields_are_repaired_before_the_planner_tool_runs(monkeypatch):
    tool = build_tool(["input", "unique", "output"])
    requests = []

    def post(url, **kwargs):
        body = kwargs["json"]
        requests.append(body)
        fields = body["tools"][0]["function"]["parameters"]["properties"]["fields"]
        assert fields["minItems"] == 1 and fields["maxItems"] == 14
        draft = dict(title="Feedback", goal="Keep distinct lines", reply="Review", lang="en",
                     fields=[] if len(requests) == 1 else [dict(name="Line", type="text")],
                     layout="Table", steps=[
                         dict(id=k, skill=k, parents=parents, parameter="", rules=[], label="")
                         for k, parents in [("input", []), ("unique", ["input"]), ("output", ["unique"])]])
        data = envelope(draft)
        data["choices"][0]["message"]["tool_calls"][0]["function"]["name"] = "build_project"
        return httpx.Response(200, request=httpx.Request("POST", url), json=data)

    monkeypatch.setattr(model_api, "configured", lambda key: "unused")
    monkeypatch.setattr(model_api.httpx, "post", post)
    result = model_api.send(dict(model=model_api.REASONER, tools=[tool], input="Keep distinct lines"), 30)[0]
    assert len(requests) == 2 and "minItems at $.fields" in requests[1]["messages"][0]["content"]
    assert json.loads(result["output"][0]["arguments"])["fields"] == [{"name": "Line", "type": "text"}]


def envelope(args):
    call = {"type": "function", "id": "review", "function": {
        "name": "review_project", "arguments": json.dumps(args)}}
    return {"choices": [{"finish_reason": "tool_calls", "message": {
        "role": "assistant", "content": None, "tool_calls": [call]}}]}


def normalize(args):
    return model_api.normalize(envelope(args), {
        "model": model_api.REASONER, "tools": [REVIEW], "tool_choice": "required"})


@pytest.mark.parametrize(("budget", "expected"), [(67, 2), (39, 1)])
def test_review_timeout_retries_only_inside_remaining_graph_budget(monkeypatch, budget, expected):
    from factory.adapters.models import workflow_assistant

    clock = [0.0]
    calls = []

    def post(url, **kwargs):
        assert kwargs["json"]["tools"][0]["function"]["name"] == "review_project"
        calls.append(kwargs["timeout"].read)
        if len(calls) == 1:
            clock[0] += 35.1
            raise httpx.ReadTimeout("synthetic slow critic")
        return httpx.Response(200, request=httpx.Request("POST", url), json=envelope(PASS))

    monkeypatch.setattr(workflow_assistant, "monotonic", lambda: clock[0])
    monkeypatch.setattr(model_api, "configured", lambda _: "unused")
    monkeypatch.setattr(httpx, "post", post)
    view = {"skills": {"business": {}, "execution": {"sheet": []}, "sources": []},
            "knowledge": {"available_skills": ["input", "output"]}}
    if expected == 2:
        result = WorkflowAdvisor().project(view, review=True, deadline=budget)
        assert 0 < calls[1] <= budget - 35.1 and result == PASS
    else:
        with pytest.raises(PlanningTimeout, match="PLANNING_TIMEOUT"):
            WorkflowAdvisor().project(view, review=True, deadline=budget)
    assert len(calls) == expected and calls[0] == 35


def test_verified_review_retries_a_slow_critic_with_lower_effort_on_the_same_model(monkeypatch):
    calls = []

    def post(url, **kwargs):
        body = kwargs["json"]
        calls.append((body["model"], body["reasoning_effort"], body["messages"]))
        if len(calls) == 1:
            raise httpx.ReadTimeout("synthetic slow critic")
        return httpx.Response(200, request=httpx.Request("POST", url), json=envelope(PASS))

    monkeypatch.setattr(model_api, "configured", lambda _: "unused")
    monkeypatch.setattr(httpx, "post", post)
    from time import monotonic
    view = {"skills": {"business": {}, "execution": {"sheet": []}, "sources": []},
            "knowledge": {"available_skills": ["input", "output"]},
            "acceptance": {"version": "business@2"}, "coverage": {"passed": True}}
    assert WorkflowAdvisor().project(view, review=True, deadline=monotonic()+60) == PASS
    assert [c[1] for c in calls] == ["high", "low"]
    assert calls[0][0] == calls[1][0] == model_api.REASONER
    assert calls[0][2] == calls[1][2]


@pytest.mark.parametrize("review", [PASS, REVISE, CLARIFY])
def test_one_complete_review_per_verdict(review):
    assert json.loads(normalize(review)["output"][0]["arguments"]) == review
    assert project_result("review_project", review, [], True) == review


@pytest.mark.parametrize("invalid", [
    {"verdict": "pass"}, {"verdict": "pass", "issues": "none", "question": 7, "extra": True},
    dict(PASS, extra=True), dict(PASS, model="fake"), dict(PASS, verdict="allow"),
    dict(PASS, issues=["Not yet ready"]), dict(PASS, question="Which data?"),
    dict(REVISE, issues=[]), dict(REVISE, issues=[1]), dict(REVISE, issues=["   "]),
    dict(REVISE, issues=["x" * 301]), dict(REVISE, issues=["fix"] * 6),
    dict(REVISE, question="Which data?"), dict(CLARIFY, issues=["Change the input"]),
    dict(CLARIFY, question="  "), dict(CLARIFY, question="x" * 801),
])
def test_invalid_review_never_becomes_a_pass(invalid):
    with pytest.raises(InvalidModelOutput):
        normalize(invalid)
    # Adapter-level protection is also required with a pre-normalized test transport.
    with pytest.raises(InvalidModelOutput):
        project_result("review_project", invalid, [], True)


@pytest.mark.parametrize("recover", [True, False])
def test_semantic_error_retries_the_critic_once_without_replaying_the_plan(monkeypatch, recover):
    sent = []
    private_issue = "synthetic-feedback-must-not-be-echoed"

    def post(url, **kwargs):
        request = kwargs["json"]
        sent.append(request)
        assert private_issue not in json.dumps(request)
        assert request["tool_choice"] == "required"
        assert [tool["function"]["name"] for tool in request["tools"]] == ["review_project"]
        value = PASS if recover and len(sent) == 2 else dict(PASS, issues=[private_issue])
        return httpx.Response(200, request=httpx.Request("POST", url), json=envelope(value))

    monkeypatch.setattr(model_api, "configured", lambda _: "unused")
    monkeypatch.setattr(model_api.httpx, "post", post)
    view = {"skills": {"business": {}, "execution": {"sheet": []}, "sources": []},
            "knowledge": {"available_skills": ["operation", "output"]}}
    if recover:
        assert WorkflowAdvisor().project(view, review=True) == PASS
    else:
        with pytest.raises(InvalidPlan, match="INVALID_MODEL_OUTPUT"):
            WorkflowAdvisor().project(view, review=True)
    assert len(sent) == 2
