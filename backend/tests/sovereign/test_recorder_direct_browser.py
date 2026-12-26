from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from factory.domain.direct_browser import BrowserTask, Proposal, validate_plan
from factory.entrypoints import recorder

TEXT = "District 4: assign Bike to Minh at Bay 7."
CONTROL = dict(label="Operator", line=4, row=["Bike", "A12"], current="", options=[])
JOB = dict(goal="Copy the assignment to the matching vehicle", excerpts=[TEXT], fields=[CONTROL])
CHANGE = dict(field=0, evidence=1, key="Bike", value="Minh")


def test_only_candidate_edits_are_returned(monkeypatch):
    proposal = Proposal(reason="ready", edits=[CHANGE])
    monkeypatch.setattr(recorder.direct.planner, "propose", lambda task: proposal)
    client = TestClient(recorder.app, headers={"X-Recorder-Session": str(uuid4())})
    url = "/api/pa/learn/browser/plan"
    response = client.post(url, json=JOB)
    assert response.json() == proposal.model_dump()
    assert response.headers["cache-control"] == "no-store"
    duplicate = JOB | {"fields": [CONTROL, CONTROL | {"line": 6}]}
    assert client.post(url, json=duplicate).json() == {"reason": "ambiguous", "edits": []}
    for v in ["secret: example", "https://local.invalid", "OTP 123456", "test@example.invalid", "0912345678"]:
        assert client.post(url, json=JOB | {"excerpts": [v]}).status_code == 422
        assert client.post(url, json=JOB | {"fields": [CONTROL | {"current": v}]}).status_code == 422
    assert client.post(url, json=JOB | {"selector": "body"}).status_code == 422


@pytest.mark.parametrize("edit", [
    dict(field=-1), dict(field=1), dict(evidence=0), dict(evidence=2),
    dict(key="A12"), dict(key=""), dict(value="M"), dict(value="invented"),
    dict(value="=123"), dict(value="+123"), dict(value="-123"),
])
def test_untrusted_edits_are_never_executable(edit):
    task = BrowserTask(**(JOB | {"excerpts": [TEXT + " =123 +123 -123"]}))
    with pytest.raises(ValueError):
        validate_plan(task, Proposal(reason="ready", edits=[CHANGE | edit]))


def test_sentence_ending_is_not_a_field_delimiter():
    task = BrowserTask(**JOB)
    change = CHANGE | {"value": "Bay 7."}
    plan = validate_plan(task, Proposal(reason="ready", edits=[change]))
    assert plan.edits[0].value == "Bay 7"


def test_instruction_only_and_dropdown_guards():
    field = CONTROL | {"line": 0, "row": [], "options": ["Blue", "Green"]}
    task = BrowserTask(goal="Set Blue instead of Red", excerpts=[], fields=[field])
    change = CHANGE | dict(key="", evidence=0, value="Blue")
    ok = Proposal(reason="ready", edits=[change])
    assert validate_plan(task, ok) == ok
    for edits in ([change | {"value": "Red"}], [change, change], []):
        with pytest.raises(ValueError):
            validate_plan(task, Proposal(reason="ready", edits=edits))
    assert not validate_plan(task, Proposal(reason="unsupported", edits=[change])).edits
