"""Counterexamples exercise the compiled runtime, without relying on the model's verdict."""
import json
from copy import deepcopy
from time import monotonic
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from factory.adapters.models import workflow_assistant
from factory.adapters.models.examples import ExampleAuthor
from factory.adapters.models.model_api import PLANNER, REASONER, VERTEX, chat_request
from factory.adapters.studio_evaluator import evaluate_studio
from factory.application.services.business_checks import BusinessChecks
from factory.application.services.studio_dag import compile_plan
from factory.domain.acceptance import LineSuite
from factory.entrypoints.recorder import app, learning


def chain(*skills):
    return [dict(id=f"op{i}", skill=k, parents=[f"op{i-1}"] if i else [], label="", rules=[],
                 parameter={"filter": "urgent", "limit": "2"}.get(k, "")) for i, k in enumerate(skills)]


def compiled(*steps):
    return compile_plan(chain(*steps), {"available_skills": dict.fromkeys(steps), "library": {}})


def expected():
    return {"cases": [
        {"inputs": ["skip", "urgent A", "urgent B", "urgent C"],
         "expected": ["urgent A", "urgent B"], "reviews": [["urgent A", "urgent B"]]},
        {"inputs": ["new", "Urgent order", "note"], "expected": ["Urgent order"], "reviews": [["Urgent order"]]}]}


def initial():
    return dict(request={"brief": "First two urgent notices, review before showing."},
                candidate={}, deadline=monotonic() + 22, attempt=1)


@pytest.mark.parametrize("order", [
    ("input", "limit", "filter", "hitl", "output"),
    ("input", "filter", "limit", "output"),
    ("input", "filter", "hitl", "limit", "output"),
])
def test_bad_logic_and_wrong_review_boundary_never_pass(order):
    calls = []

    def author(context, deadline):
        assert set(context) == {"brief", "boundary", "decisions"}
        assert "candidate" not in context and "graph" not in context
        calls.append(context)
        return expected()

    state = initial()
    checks = BusinessChecks(author, evaluate_studio)
    saved, reason = checks.verify(state, compiled(*order), {}, None)
    assert reason and saved["suite"] == expected()
    correct = compiled("input", "filter", "limit", "hitl", "output")
    assert checks.verify(state | {"examples": saved, "attempt": 2}, correct, {}, None) == (saved, None)
    assert checks.verify(state, correct, {}, {"_examples": saved}) == (saved, None)
    assert checks.verify(state, compiled(*order), {}, {"_examples": saved})[1]
    assert checks.verify(state | {"examples": saved}, compiled("rss", "output"), {}, None)[1]
    assert checks.verify(state | {"request": {"brief": "Other"}}, correct, {}, {"_examples": saved})[1]
    assert len(calls) == 1


def test_held_out_examples_must_be_distinct_closed_and_preserve_whitespace():
    first = expected()["cases"][0]
    for cases in ([first], [first, first], [first, first | {"inputs": ["X"], "code": "run"}]):
        with pytest.raises(ValidationError):
            LineSuite.model_validate({"cases": cases})
    value = expected()
    value["cases"][0]["inputs"][0] = "  input  "
    assert LineSuite.model_validate(value).cases[0].inputs[0] == "  input  "


def test_arithmetic_inversion_and_exceptions_are_checked_on_synthetic_batches_only():
    catalog = {"tables": {"sample": {"fields": {"a": "number", "b": "number"},
                                     "rows": [{"a": 3, "b": 3}]}}, "skills": {"compute": {}}}
    original = deepcopy(catalog)
    design = dict(source="sample", title="Change", business="table-analysis", required=["a", "b"],
                  steps=[dict(skill="compute", args=["b", "-", "$a", "change"])])
    examples = {"cases": [
        {"inputs": [["4", "0"], ["2", ""]], "expected": [["4", "0", "-4"]], "exceptions": [1]},
        {"inputs": [["2", "7"]], "expected": [["2", "7", "5"]], "exceptions": []}]}

    def author(data, deadline):
        assert "rows" not in data["boundary"] and "steps" not in data
        return examples

    checks = BusinessChecks(author, evaluate_studio)
    state = initial() | {"candidate": {"design": design}, "request": {"brief": "Report b minus a"}}
    saved, error = checks.verify(state, {}, catalog, None)
    assert not error
    design["steps"][0]["args"] = ["a", "-", "$b", "change"]
    assert checks.verify(state, {}, catalog, {"_examples": saved})[1]
    assert catalog == original


@pytest.mark.parametrize("repair", [False, True])
def test_wrong_executable_plan_is_replanned_once_or_blocked(monkeypatch, assessed, repair):
    calls, authored = [], []

    def author(_, context, deadline):
        authored.append(context)
        return expected()

    def answer(payload, timeout):
        name = payload["tools"][0]["name"]
        if name == "review_project":
            assert repair and payload["model"] == REASONER
            result = dict(verdict="pass", issues=[], question="")
        else:
            assert name == "build_project" and payload["model"] == PLANNER
            wire = chat_request(payload)
            assert wire["provider"]["only"] == [VERTEX] and not wire["provider"]["allow_fallbacks"]
            assert wire["reasoning"]["effort"] == "minimal"
            view = json.loads(payload["input"])
            if calls:
                assert view["critique"] and view["previous"]
                assert view["counterexample"]["expected"]["rows"] == ["urgent A", "urgent B"]
                assert "Urgent order" not in json.dumps(view)
            ops = ("filter", "limit") if repair and calls else ("limit", "filter")
            result = dict(title="Review", fields=[dict(type="text", name="Notice")], layout="Table",
                          goal="Filter", reply="Ready", lang="en", steps=chain("input", *ops, "hitl", "output"))
        calls.append(name)
        return {"status": "completed", "output": [dict(type="function_call", name=name,
                                                          arguments=json.dumps(result))]}

    monkeypatch.setattr(ExampleAuthor, "__call__", author)
    monkeypatch.setattr(learning, "catalog", lambda: {"tables": {}, "skills": {}, "paths": []})
    monkeypatch.setattr(workflow_assistant, "_response", answer)
    client = TestClient(app, headers={"X-Recorder-Session": str(uuid4())})
    brief = initial()["request"]["brief"]
    token = assessed(client, brief, blocked=not repair)
    if repair:
        offer = client.post("/api/pa/learn/project/preview",
                            json={"assessment": token, "brief": brief, "language": "en"}).json()
        assert offer["planning"]["prechecked"] and offer["planning"]["attempts"] == 2
        assert offer["planning"]["business_test"] == {"scope": "lines", "passed": 2}
    else:
        assert "test results did not match" in token
    assert len(authored) == 1
    assert calls == ["build_project", "build_project"] + (["review_project"] if repair else [])


def test_author_limits_are_enforced_locally_and_bad_samples_never_execute(monkeypatch):
    import httpx
    from factory.adapters.models import model_api
    from factory.application.services.teaching import Unavailable

    def invoke(url, **kw):
        b = kw["json"]
        assert b["model"] == PLANNER and b["reasoning"] == {"effort": "low"}
        assert b["provider"]["only"] == [VERTEX] and not b["provider"]["allow_fallbacks"]
        assert not any(k in b for k in ("_example_author", "_context_keys"))
        calls.append(b)
        value = {"cases": [expected()["cases"][0]]}
        fn = dict(name="check_examples", arguments=json.dumps(value))
        msg = dict(role="assistant", tool_calls=[dict(type="function", id="test", function=fn)])
        return httpx.Response(200, request=httpx.Request("POST", url), json={
            "provider": "Google", "model": PLANNER, "choices": [dict(message=msg, finish_reason="tool_calls")]})

    calls = []
    monkeypatch.setattr(model_api, "key_for", lambda *_: {})
    monkeypatch.setattr(httpx, "post", invoke)
    checks = BusinessChecks(ExampleAuthor(), lambda *_: pytest.fail("Invalid cases must never run"))
    with pytest.raises(Unavailable, match="EXAMPLES_UNAVAILABLE"):
        checks.verify(initial(), compiled("input", "output"), {}, None)
    assert len(calls) == 2 and "minItems" in calls[1]["messages"][0]["content"]


def test_architecture_falls_back_only_on_transient_errors(monkeypatch):
    import httpx
    from factory.adapters.models.model_api import KIMI, ROUTER

    calls = []
    from factory.adapters.models import model_api

    def respond(url, **kw):
        calls.append((url, kw["json"]["model"]))
        request = httpx.Request("POST", url)
        if len(calls) == 1:
            return httpx.Response(503, request=request)
        return httpx.Response(200, request=request, json={"model": REASONER, "choices": [
            dict(finish_reason="stop", message=dict(role="assistant", content="Please clarify."))]})

    monkeypatch.setattr(model_api, "key_for", lambda *_: {})
    monkeypatch.setattr(httpx, "post", respond)
    view = dict(brief="Notice processor", language="en", reasoning="medium",
                knowledge={"available_skills": ["input", "output"]},
                skills={"business": {}, "execution": {"sheet": []}, "sources": []})
    result = workflow_assistant.WorkflowAdvisor().project(view, deadline=monotonic()+22)
    assert calls == [(ROUTER + "/chat/completions", PLANNER), (KIMI, REASONER)]
    assert result["model"] == REASONER and result["reply"] == "Please clarify."


@pytest.mark.parametrize("kind,required,reported", [("lines", 0, 1), ("report_rows", 2, 1), ("register_rows", 1, 0)])
@pytest.mark.parametrize("recovers", [False, True])
def test_examples_follow_predeclared_approvals_with_one_shared_retry(monkeypatch, kind, required, reported, recovers):
    from factory.application.ports.planning_errors import Unavailable

    calls = []

    def answer(body, timeout):
        calls.append(json.loads(body["input"]))
        count = required if recovers and len(calls) == 2 else reported
        cases = [dict(inputs=[v], expected=[v], reviews=[[v]] * count) for v in ["One", "Two"]]
        return {"output": [{"arguments": json.dumps({"cases": cases})}]}, {}

    monkeypatch.setattr("factory.adapters.models.examples.send", answer)
    context = {"brief": "Deliver the batches", "boundary": {"kind": kind},
               "criteria": {"approvals": required, "outputs": []}}
    if not recovers:
        with pytest.raises(Unavailable, match="ACCEPTANCE_EXAMPLES_UNAVAILABLE"):
            ExampleAuthor()(context, monotonic() + 20)
    else:
        suite = ExampleAuthor()(context, monotonic() + 20)
        assert all(len(c["reviews"]) == required for c in suite["cases"])
    assert calls == [context, context]


def test_criteria_reach_the_example_writer_before_planning():
    captured = []
    requirements = {"source": "report_rows", "approvals": 1, "outputs": ["Region"]}

    class Author:
        def criteria(self, scope, deadline):
            return requirements

        def __call__(self, data, deadline):
            captured.append(data)
            return {"cases": [dict(inputs=[v], expected=[v], reviews=[[v]]) for v in ["East", "West"]]}

    checks = BusinessChecks(Author(), evaluate_studio, mode="1")
    capabilities = {"skills": {"sources": {}}, "meanings": {}, "joins": []}
    request = {"brief": "Review a region table", "language": "en"}
    result = checks.prepare(request, {"edition": 1, "evidence": {}}, capabilities, monotonic() + 10, None)
    assert result["verification"]["requirements"] == requirements
    assert captured[0]["criteria"] == requirements


@pytest.mark.parametrize("kind", ["report_rows", "register_rows", "lines"])
@pytest.mark.parametrize("recover", [True, False])
def test_only_pre_extracted_rows_require_canonical_example_inputs(monkeypatch, kind, recover):
    from factory.application.ports.planning_errors import Unavailable

    calls = []

    def answer(body, timeout):
        calls.append(body)
        rows = ["A"] if len(calls) == 2 and recover else [" A ", ""]
        cases = [dict(inputs=rows, expected=["A"], reviews=[]), dict(inputs=["B"], expected=["B"], reviews=[])]
        return {"output": [{"arguments": json.dumps({"cases": cases})}]}, {}

    monkeypatch.setattr("factory.adapters.models.examples.send", answer)
    context = {"brief": "Deliver rows", "boundary": {"kind": kind}}
    if not recover and kind != "lines":
        with pytest.raises(Unavailable, match="ACCEPTANCE_EXAMPLES_UNAVAILABLE"):
            ExampleAuthor()(context, monotonic() + 20)
    else:
        suite = ExampleAuthor()(context, monotonic() + 20)
        assert suite["cases"][0]["inputs"] == ([" A ", ""] if kind == "lines" else ["A"])
    assert len(calls) == (1 if kind == "lines" else 2)
    if len(calls) == 2:
        assert "expected_nonempty_unpadded_rows" in calls[1]["instructions"]
        assert calls[0]["input"] == calls[1]["input"]
