from uuid import uuid4

from fastapi.testclient import TestClient

from factory.entrypoints.recorder import app


PATH = "/api/pa/learn/supplier/"


def client():
    return TestClient(app, headers={"X-Recorder-Session": str(uuid4())})


def test_supplier_preview_evidence_and_human_decisions():
    tab = client()
    rows = tab.get(PATH + "sources?language=vi").json()
    assert len(rows) == 10
    assert rows[0]["vendorId"] == rows[8]["vendorId"] == "VN-341"
    assert rows[0]["riskHistory"] == [{"version": 1, "status": "Cleared"}, {"version": 2, "status": "In review"}]
    assert rows[0]["ownerName"] == "Mai Linh" and not rows[0]["ready"]
    assert rows[8]["ready"] and rows[8]["risk"] == "Cleared"
    assert rows[0]["sources"][-1]["system"] == "Teams inbox"
    assert sum(row["ready"] for row in rows) == 3
    assert sum(row["eligible"] for row in rows) == 6
    assert not rows[7]["eligible"] and not rows[7]["ready"]

    url = PATH + "command"
    ctx = dict(room=str(uuid4()), language="vi", revision=0, runId="")

    def run(action, expected=200, **params):
        payload = dict(ctx, mutation=str(uuid4()), action=action, **params)
        response = tab.post(url, json=payload)
        assert response.status_code == expected, response.text
        if expected != 200:
            return
        result = response.json()
        assert tab.post(url, json=payload).json() == result
        assert tab.post(url, json=payload | {"language": "en"}).status_code == 409
        assert result["records"] == rows
        state = result["tracker"]
        assert len(result["activity"]) == state["revision"]
        ctx.update(revision=state["revision"], runId=state["runId"])
        return state

    run("run", 409)
    run("preview", 422, config={"reviewSheet": False})
    assert run("preview")["phase"] == "preview"
    cmd = dict(ctx, mutation=str(uuid4()), action="run")
    assert client().post(url, json=cmd).status_code == 409
    assert tab.post(url, json=cmd | {"runId": ""}).status_code == 409
    run("review", 409)
    assert run("run")["drafts"] == []
    assert tab.post(url, json=cmd).status_code == 409
    first = "AR-26001"
    run("send", 409, id=first)
    drafts = run("review")["drafts"]
    assert [draft["id"] for draft in drafts] == [row["id"] for row in rows if row["eligible"]]
    run("send", 409, id=first)
    run("approve", 409, id="AR-26009")
    approved = run("approve", id=first, body="Please update the status. token=maskedtest")["drafts"]
    assert [d["status"] for d in approved] == ["approved"] + ["pending"] * 5
    assert "maskedtest" not in approved[0]["body"]
    assert run("send", id=first)["drafts"][0]["status"] == "sent"
    run("send", 409, id=first)
    for draft in drafts[1:]:
        state = run("reject", id=draft["id"])
    assert state["phase"] == "complete" and not state["scheduled"]
