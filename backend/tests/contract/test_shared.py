import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from factory.application.ports.studio import Change, Conflict, Expired, PendingReview
from factory.entrypoints.atomix import app


def test_human_review_requires_a_distinct_approval_node():
    graph = {"nodes": [{"id": key, "type": "skill", "position": {"x": 0, "y": 0},
                        "data": {"skill": key}} for key in ("input", "hitl", "output")],
             "edges": [{"id": a + ">" + b, "source": a, "target": b}
                       for a, b in (("input", "hitl"), ("hitl", "output"))]}
    review = dict(id="r-1", version=1, graph=graph, node="hitl", context=[], rows=["Demo"],
                  trigger="Canvas", seen=[], approved=[])
    assert PendingReview(**review).node == "hitl"
    for invalid in ({"node": "output"}, {"approved": ["hitl"]}, {"approved": ["unknown"]}):
        with pytest.raises(ValidationError):
            PendingReview(**(review | invalid))


USER = "an.tm@acb.example"
HEADERS = {"X-Atoms-Client": "studio", "X-Atoms-Account": USER}
URL = "/api/v1/studio/"
EDIT = {"id": "60fdb9e9-dd06-4380-9e82-b6588b32262d", "base": 0, "items": {"layout": {"acb-sourcing": 2}}}


class Stub:
    def issue(self, username, sandbox):
        assert username == USER
        return "test-session"

    def read(self, username, token, since):
        if token != "test-session":
            raise Expired()
        return {"version": 3, "items": {}, "history": {}} if since != 3 else None

    def commit(self, username, token, change):
        raise Conflict()

    def revoke(self, token):
        assert token == "test-session"


def test_account_boundaries(monkeypatch):
    monkeypatch.setattr(app.state, "studio", Stub(), raising=False)
    c = TestClient(app, base_url="https://testserver")
    login = {"username": USER, "password": "vnpt-demo"}
    assert c.post(URL+"login", json=login).status_code == 403
    c.headers.update(HEADERS)
    assert c.get(URL+"workspace").status_code == 401
    assert c.post(URL+"login", json={**login, "password": "wrong"}).status_code == 401
    r = c.post(URL+"login", json=login)
    assert r.status_code == 200 and "HttpOnly" in r.headers["Set-Cookie"]
    assert c.get(URL+"workspace?since=3").status_code == 204
    assert c.get(URL+"workspace").json()["version"] == 3
    assert c.get(URL+"workspace", headers={"X-Atoms-Account": "vy.lt@acb.example"}).status_code == 401
    assert c.put(URL+"workspace", json=EDIT).status_code == 409
    assert c.post(URL+"logout").status_code == 200
    assert c.get(URL+"workspace").status_code == 401


@pytest.mark.parametrize("items", [
    {}, {"session:other": {"id": "acb-sourcing", "messages": [], "versions": []}},
    {"desk:test": {"history": []}}, {"account": {}}, {"flow:abc": {"nodes": "no", "edges": []}},
    {"layout": {"__proto__": 0}}, {"recipes": [{"name": "x", "steps": [{"op": "execute"}]}]},
    {"rows:acb-sourcing:0": []}, {"rows:acb-sourcing:1": [[{"field": "data"}]]},
    {"rows:acb-sourcing:1": [["x" * 513]]},
])
def test_invalid_items(items):
    with pytest.raises(ValidationError):
        Change.model_validate({**EDIT, "items": items})
