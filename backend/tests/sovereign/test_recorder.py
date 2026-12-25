from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from factory.application.ports.recorder import Suggestion
from factory.application.services.recorder import display_answer
from factory.domain.invoices import Trace, compile_invoice, execute_invoice
from factory.entrypoints.recorder import app, assistant
from factory.sovereign.recorder import INVOICES, ORDERS

ACTIONS = ["open", "map_amount", "map_po", "lookup", "zero", "invoice_minus_po", "exceptions", "save"]


def test_currency_is_not_a_phone_number():
    assert display_answer("240.080.000 VND và 0901234567") == "240.080.000 VND và [masked]"


def studio():
    return TestClient(app, headers={"X-Recorder-Session": str(uuid4())})


def proposal(actions=ACTIONS):
    return {"version": 0, "trace": {"actions": actions, "source": "practice", "title": "Invoice"}}


def post(client, path, data):
    response = client.post("/api/pa/" + path, json=data)
    assert response.status_code == 200, response.text
    return response.json()


def rev(job):
    return {"job_id": job["id"], "version": job["version"]}


def test_end_to_end():
    c = studio()
    assert "invoice" in c.get("/api/pa/context").json()["policy"]["en"]
    job = post(c, "propose", proposal())
    assert post(c, "propose", proposal()) == job
    assert job["phase"] == "CONFIRM"
    assert job["factory"]["release"] == "d19d10af-bf21-4aaf-ba78-cb532e264139"
    assert c.post("/api/pa/advance", json=rev(job) | {"action": "APPLY"}).status_code == 409
    assert studio().get("/api/pa/context").json()["job"] is None
    assert studio().post("/api/pa/advance", json=rev(job) | {"action": "CONFIRM"}).status_code == 409
    for action, phase in zip(["CONFIRM", "PROPOSE", "TEST", "APPROVE", "APPLY"],
                             ["PROPOSE", "BUILD", "TESTED", "APPROVED", "APPLIED"], strict=True):
        expected = rev(job) | {"action": action}
        job = post(c, "advance", expected)
        assert job["phase"] == phase
        assert c.post("/api/pa/advance", json=expected).status_code == 409
        if phase == "TESTED":
            assert job["report"]["passed"]
            assert post(c, "run", rev(job) | {"code": "ALL"})["result"]["receipt"] is None
    assert len(job["events"]) == 10
    run = rev(job) | {"code": "ALL"}
    first = post(c, "run", run)["result"]
    assert [r["code"] for r in first["rows"] if r["visible"]] == ["PO-001","PO-008","PO-009","PO-011"]
    assert first["rows"][1]["delta"] == 80_000
    assert first["receipt"] and not first["repeat"]
    second = post(c, "run", run)["result"]
    assert second["repeat"] and second["receipt"] == first["receipt"]
    row = post(c, "run", run | {"code": "PO-014", "billed": 99999999})["result"]["rows"][0]
    assert row["delta"] == -1 and row["visible"]
    edit = post(c, "propose", proposal(ACTIONS + ["po_minus_invoice"]) | rev(job))
    assert edit["phase"] == "CONFIRM" and not edit["report"] and not edit["result"]
    assert edit["factory"]["release"] != job["factory"]["release"]
    assert c.post("/api/pa/run", json=run).status_code == 409


def test_two_tabs():
    c = studio()
    job = post(c, "propose", proposal())
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda _: c.post("/api/pa/advance", json=rev(job) | {"action": "CONFIRM"})
                                .status_code, range(2)))
    assert sorted(results) == [200, 409]


@pytest.mark.parametrize("actions", [ACTIONS[:-1], ACTIONS[:5] + ACTIONS[6:], ACTIONS + ["export"],
                                     ACTIONS[:3] + ACTIONS[4:], ACTIONS[:-2] + ["save"]])
def test_missing_or_unknown_actions(actions):
    assert studio().post("/api/pa/propose", json=proposal(actions)).status_code == 422


def test_formula_and_holdout():
    actions = ACTIONS[:4] + ["formula_minus", "all", "save"]
    spec = compile_invoice(Trace(**proposal(actions)["trace"]))
    rows = execute_invoice(spec, INVOICES, ORDERS)
    assert all(row["visible"] for row in rows)
    assert rows[1]["delta"] == -80_000 and rows[1]["reasons"] == ["amount_mismatch"]
    assert rows[2]["reasons"] == ["missing_acceptance"]
    assert execute_invoice(spec, INVOICES, ORDERS[1:])[0]["reasons"][0] == "missing_order"
    assert execute_invoice(spec, INVOICES, [*ORDERS, ORDERS[0]])[0]["reasons"][0] == "multiple_orders"


def test_turn_is_advisory(monkeypatch):
    def reply(context):
        assert "person@example.com" not in str(context)
        return Suggestion(reply="OK", sign="invoice_minus_po", scope=None), {"model": "test"}
    monkeypatch.setattr(assistant.advisor, "respond", reply)
    c = studio()
    body = dict(locale="vi", step="sign", text="person@example.com", actions=ACTIONS[:5], recent=[], live=True)
    assert post(c, "turn", body)["sign"] == "invoice_minus_po"
    assert c.get("/api/pa/context").json()["job"] is None
    for rejected in [{"action": "APPROVE"}, {"live": False}, {"model": "other"}]:
        assert c.post("/api/pa/turn", json=body | rejected).status_code == 422
