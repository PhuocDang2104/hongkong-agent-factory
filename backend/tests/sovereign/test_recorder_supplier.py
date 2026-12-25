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
    base = run("preview")
    assert base["phase"] == "preview" and not base["drafts"]
    assert not base["config"]["gmail"] and not base["config"]["reviewSheet"]
    run("run", 409)
    run("review", 409)
    run("extend", 422)
    run("extend", 422, reminderDays=7, config={"reviewDraft": False})
    run("extend", 422, reminderDays=-1)
    run("extend", 422, reminderDays=366)
    run("extend", 422, reminderDays=7, id="AR-26001")
    edited = run("extend", reminderDays=7)
    assert edited["phase"] == "preview" and not edited["drafts"]
    assert edited["runId"] != base["runId"]
    assert all(edited["config"][k] for k in ("gmail", "reviewDraft", "reviewSheet"))
    run("send", 409, id="AR-26001")
    run("run", 409, runId=base["runId"])
    run("run", 409, revision=base["revision"])
    cmd = dict(ctx, mutation=str(uuid4()), action="run")
    assert client().post(url, json=cmd).status_code == 409
    assert tab.post(url, json=cmd | {"runId": ""}).status_code == 409
    run("review", 409)
    assert run("run")["drafts"] == []
    run("extend", 409, reminderDays=9)
    assert tab.post(url, json=cmd).status_code == 409
    first = "AR-26001"
    run("send", 409, id=first)
    drafts = run("review")["drafts"]
    run("extend", 409, reminderDays=4)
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


def test_query_can_set_an_age_but_cannot_skip_approval():
    tab = client()
    ctx = dict(room=str(uuid4()), language="en", revision=0, runId="")

    def issue(action, **fields):
        response = tab.post(PATH + "command", json=dict(ctx, mutation=str(uuid4()), action=action, **fields))
        assert response.status_code == 200, response.text
        result = response.json()
        state = result["tracker"]
        ctx.update(revision=state["revision"], runId=state["runId"])
        return result

    issue("preview")
    preview = issue("extend", reminderDays=30)
    eligible = [r["id"] for r in preview["records"] if not r["ready"] and r["days"] >= 30]
    assert eligible and len(eligible) < 6
    assert issue("run")["tracker"]["drafts"] == []
    drafts = issue("review")["tracker"]["drafts"]
    assert [d["id"] for d in drafts] == eligible
    assert all(d["status"] == "pending" for d in drafts)
