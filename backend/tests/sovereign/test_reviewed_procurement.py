"""Run the signed-in Mirror sample through the real Factory compiler and approval boundary."""
from collections import deque
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from factory.adapters.models import workflow_assistant
from factory.application.services.reviewed_examples import (
    PROCUREMENT_BRIEF, PROCUREMENT_DESCRIPTION, _PREVIOUS_BRIEF, _PREVIOUS_DESCRIPTION,
)
from factory.domain.requirements import FIELDS
from factory.entrypoints.recorder import app, assessments, conversation, learning, projects

BASE = "/api/pa/learn/"
OFFER = dict(language="en", brief=PROCUREMENT_BRIEF, description=PROCUREMENT_DESCRIPTION, input_reports=True)


@pytest.fixture
def session(monkeypatch):
    monkeypatch.setattr(learning, "spent", deque())
    monkeypatch.setattr(learning, "catalog", lambda: {"tables": {}, "paths": [], "skills": {}})
    monkeypatch.setattr(workflow_assistant, "_response", lambda *_: pytest.fail("replanned a reviewed sample"))
    monkeypatch.setattr(assessments.model, "audit", lambda _: pytest.fail("unnecessary model call"))
    return TestClient(app, headers={"X-Recorder-Session": str(uuid4())})


def test_manual_example_compiles_before_display_and_needs_assessment_before_build(session, monkeypatch):
    monkeypatch.setattr("factory.adapters.models.examples.ExampleAuthor.__call__",
                        lambda *_: pytest.fail("A reviewed sample must provide its own cases"))
    result = session.post(BASE + "recommendation", json=OFFER)
    assert result.status_code == 200 and result.json() == {"supported": True}
    suite = next(reversed(projects.recommendations.values()))[1]["_examples"]
    assert suite["kind"] == "report_rows" and suite["version"] == "reviewed-procurement@3"
    assert all(case["reviews"] == [case["expected"]] for case in suite["suite"]["cases"])
    assert not any(str(key[0]) == session.headers["X-Recorder-Session"] for key in projects.pending)
    audits = []

    def audit(data):
        audits.append(data["phase"])
        assert data["scope"]["steps"] == ["textInput", "tableReport", "hitl", "output"]
        return dict(intent="dialogue", interaction="none", saved_slot=0)

    monkeypatch.setattr(assessments.model, "audit", audit)
    monkeypatch.setattr(conversation.model, "reply", lambda data, invoke: "Review the sample table in Studio.")
    monkeypatch.setattr(assessments.model, "assess", lambda *_: dict(
        creating=True, brief="$candidate", question="", choices=[],
        decisions={field: dict(status="user", quote="Create a manual agent", detail=field) for field in FIELDS}))
    result = session.post(BASE + "chat", json=dict(
        message=PROCUREMENT_BRIEF, locale="en", input_reports=True, thread=str(uuid4()),
        view={"page": "assistant", "discovery": True})).json()
    assert audits == ["verified"]
    assert result["discovery"] == dict(stage="ready", brief=PROCUREMENT_BRIEF, choices=[])
    identity = dict(language="en", brief=PROCUREMENT_BRIEF, input_reports=True)
    preview = session.post(BASE + "project/preview", json=identity | {"assessment": result["assessment"]["id"]})
    assert preview.json()["planning"]["prechecked"] and preview.json()["trace"]["phase"] == "PROPOSE"
    built = session.post(BASE + "project", json=identity | {
        "project": str(uuid4()), "ticket": preview.json()["ticket"]}).json()
    assert built["factory"]["phase"] == "TESTED"
    assert [field["name"] for field in built["spec"]["fields"]] == ["Item", "Status", "Owner"]
    assert [n["data"]["skill"] for n in built["factory"]["graph"]["nodes"]] == [
        "textInput", "tableReport", "hitl", "output"]


def test_recheck_revokes_previous_candidate_on_failed_preflight(session, monkeypatch):
    assert session.post(BASE + "recommendation", json=OFFER).json() == {"supported": True}

    assert any(str(key[0]) == session.headers["X-Recorder-Session"] for key in projects.recommendations)

    def reject(*_):
        raise ValueError("Current sandbox failed")

    monkeypatch.setattr(projects.factory, "preflight", reject)
    assert session.post(BASE + "recommendation", json=OFFER).json() == {
        "supported": False, "ask": True, "reason": "unverified"}
    assert not any(str(key[0]) == session.headers["X-Recorder-Session"] for key in projects.recommendations)


@pytest.mark.parametrize("brief,description,version", [
    (_PREVIOUS_BRIEF, _PREVIOUS_DESCRIPTION, "reviewed-procurement@1"),
    ("Example — " + PROCUREMENT_BRIEF, PROCUREMENT_DESCRIPTION, "reviewed-procurement@2"),
])
def test_previous_exact_sample_still_compiles_for_open_tabs(session, brief, description, version):
    old = OFFER | dict(brief=brief, description=description)
    assert session.post(BASE + "recommendation", json=old).json() == {"supported": True}
    assert next(reversed(projects.recommendations.values()))[1]["_examples"]["version"] == version


@pytest.mark.parametrize("change", [
    {"brief": _PREVIOUS_BRIEF}, {"description": _PREVIOUS_DESCRIPTION},
    {"language": "vi"}, {"input_reports": False}, {"brief": PROCUREMENT_BRIEF + " "},
    {"description": PROCUREMENT_DESCRIPTION + " "}, {"device": {"protocol": 2}},
    {"recipes": [{"name": "Local", "steps": []}]},
])
def test_manual_example_only_matches_exact_context_and_copy(session, monkeypatch, change):
    monkeypatch.setattr(assessments.model, "audit",
                        lambda _: dict(intent="restricted", interaction="none", saved_slot=0))
    response = session.post(BASE + "recommendation", json=OFFER | change)
    assert response.json() == {"supported": False, "ask": False, "reason": "unsafe"}
