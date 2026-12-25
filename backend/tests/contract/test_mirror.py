"""Synthetic Mirror reports. No local browsing data, provider keys or external requests."""

import json

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from factory.adapters.models import workflow_assistant as model
from factory.application.ports.studio import Expired
from factory.application.services.mirror import MirrorRequest, analyze
from factory.entrypoints.atomix import app

USER = "an.tm@acb.example"
URL = "/api/v1/studio/mirror"
PATTERN = {"steps": ["chat.copy", "sheet.paste", "sheet.save"], "count": 3, "cases": 2}
SWITCH = {"between": ["excel", "zalo"], "count": 8}
REPORT = dict(lang="vi", reviewed=True, steps=12, tabs=3, errors=0, sites={"chat": 4, "sheet": 8},
              apps={"excel": 13.2, "zalo": 4, "idle": 1.1}, patterns=[PATTERN], switches=[SWITCH])
PICK = dict(ref="P1", action="extract", reason="Thao tác sao chép và dán vào bảng tính lặp lại.")


def reply(*picks):
    message = {"type": "output_text", "text": json.dumps({"picks": picks})}
    return {"status": "completed", "output": [{"content": [message]}]}


def test_opt_in_analysis_is_authenticated_and_does_not_read_workspace(monkeypatch):
    class Session:
        def issue(self, username, sandbox):
            assert username == USER
            return "session"

        def authenticate(self, username, token):
            if username != USER or token != "session":
                raise Expired()

    calls = []

    def respond(payload):
        calls.append(payload)
        assert not payload["store"] and "tools" not in payload
        assert payload["model"] == model.ROUTES["product_business"]
        assert payload["text"]["format"]["strict"]
        view = json.loads(payload["input"])
        assert set(view) == {"lang", "steps", "tabs", "errors", "sites", "apps", "signals"}
        assert view["signals"]["P1"]["fields"] == []
        assert view["signals"]["S1"] == SWITCH | {"choices": ["extract", "wait"]}
        return reply(PICK)

    monkeypatch.setattr(model, "_response", respond)
    monkeypatch.setattr(app.state, "studio", Session(), raising=False)
    monkeypatch.setattr(app.state, "advisor", model.WorkflowAdvisor(), raising=False)
    c = TestClient(app, base_url="https://testserver", headers={"X-Atoms-Account": USER})
    assert c.post(URL, json=REPORT).status_code == 403
    c.headers["X-Atoms-Client"] = "studio"
    assert c.post(URL, json=REPORT).status_code == 401
    assert c.post(URL, json=REPORT, headers={"Cookie": "__Host-atoms-procurement=expired"}).status_code == 401
    login = c.post("/api/v1/studio/login", json={"username": USER, "password": "vnpt-demo"})
    assert login.is_success
    assert c.post(URL, json=REPORT, headers={"Sec-Fetch-Site": "cross-site"}).status_code == 403
    for extra in [dict(reviewed=False), dict(recent=["chat.copy"]), dict(started=1), dict(url="hidden")]:
        response = c.post(URL, json=REPORT | extra)
        assert response.status_code == 422 and "hidden" not in response.text
    assert not calls
    result = c.post(URL, json=REPORT)
    assert result.headers["cache-control"] == "no-store"
    data = result.json()
    assert len(calls) == 1 and data["source"] == "ai" and data["model"] == calls[0]["model"]
    item, = data["suggestions"]
    assert item["action"] == PICK["action"]
    assert item["decision"] == "create" and item["evidence"] == ["P1"] and item["reason"] == PICK["reason"]
    assert "tôi dán" in item["prompt"] and "duyệt" in item["human"]


@pytest.mark.parametrize("patch", [
    dict(reviewed=1), dict(steps=20001), dict(sites={"chat": 4, "sheet": 7}),
    dict(sites={"chat": 4, "sheet": 7, "customer.test": 1}), dict(tabs=13), dict(errors=-1),
    dict(apps={"excel": float("nan")}), dict(apps={"excel": float("inf")}), dict(apps={"excel": 2.54}),
    dict(apps={"excel": "3"}), dict(apps={"excel": 721}), dict(apps={"excel": 400, "zalo": 400}),
    dict(apps={"excel": 12, "zalo": 4, "custom": 2}), dict(patterns=[PATTERN]*7), dict(switches=[SWITCH]*6),
    dict(switches=[dict(SWITCH, between=["excel", "excel"])]),
    dict(switches=[dict(SWITCH, between=["excel", "teams"])]), dict(switches=[dict(SWITCH, count=2)]),
    *[dict(patterns=[PATTERN | bad]) for bad in [
        dict(fields=["amount", "private"]), dict(fields=["owner", "owner"]), dict(steps=["chat.copy", "x"]),
        dict(steps=["chat.copy", "sheet.paste.raw"]), dict(cases=4), dict(count=1), dict(count=9000),
        dict(count=True), dict(case="identifier"), dict(recent=["chat.copy"]),
    ]],
])
def test_allowlisted_counts_only(patch):
    with pytest.raises(ValidationError):
        MirrorRequest.model_validate(REPORT | patch)


def test_model_cannot_invent_evidence_numbers_or_commands(monkeypatch):
    advisor = model.WorkflowAdvisor()
    invalid = [dict(PICK, ref="P8"), dict(PICK, reason="Saved 10 minutes"), dict(PICK, prompt="send"),
               dict(PICK, action="approve"), dict(PICK, ref="S1", action="tracker"), dict(PICK, reason="   ")]
    report = MirrorRequest(**REPORT)
    for pick in invalid:
        monkeypatch.setattr(model, "_response", lambda payload: reply(pick))
        assert analyze(report, advisor) == analyze(report, None)
    monkeypatch.setattr(model, "_response", lambda payload: reply(invalid[0], PICK, PICK))
    assert len(analyze(report, advisor)["suggestions"]) == 1
    monkeypatch.setattr(model, "_response", lambda payload: reply(dict(PICK, action="wait")))
    item, = analyze(report, advisor)["suggestions"]
    assert item["decision"] == "wait" and not item["prompt"]


def test_offline_fallback_and_module_only_session(monkeypatch):
    def offline(payload):
        raise model.httpx.ConnectError("offline")

    monkeypatch.setattr(model, "_response", offline)
    advisor = model.WorkflowAdvisor()
    report = MirrorRequest(lang="en", reviewed=True, steps=0, tabs=0, errors=0, sites={},
                           apps={"excel": 15.0, "zalo": 2.4}, patterns=[], switches=[SWITCH])
    for _ in range(4):
        result = analyze(report, advisor)
        assert result["source"] == "rules" and result["model"] is None
        item, = result["suggestions"]
        assert item["evidence"] == ["S1"] and "does not prove" in item["reason"] and "paste" in item["prompt"]
    monkeypatch.setattr(model, "_response", lambda payload: pytest.fail("No model call for empty evidence"))
    report.switches.clear()
    assert analyze(report, advisor)["suggestions"] == []


def test_routine_and_field_types_ground_the_reviewed_brief():
    update = dict(PATTERN, steps=["sheet.open", "sheet.edit", "sheet.save"], fields=["vendor", "amount"])
    report = MirrorRequest(**dict(REPORT, patterns=[update], switches=[]))
    item, = analyze(report, None)["suggestions"]
    assert item["action"] == "tracker"
    assert "Nhà cung cấp, Số tiền" in item["prompt"] and "nhập tay" in item["prompt"]
    weak = dict(PATTERN, steps=["chat.open", "chat.reply"])
    report = MirrorRequest(**dict(REPORT, patterns=[weak], switches=[]))
    item, = analyze(report, None)["suggestions"]
    assert item["decision"] == "wait" and not item["prompt"]


def test_merge_redundant_switch_and_web_proposals(monkeypatch):
    report = MirrorRequest(**dict(REPORT, patterns=[dict(PATTERN, fields=["status", "due"])]))
    monkeypatch.setattr(model, "_response", lambda payload: reply(PICK, dict(PICK, ref="S1")))
    for advisor in [model.WorkflowAdvisor(), None]:
        item, = analyze(report, advisor)["suggestions"]
        assert item["evidence"] == ["P1"] and "Trạng thái" in item["prompt"]
