"""End-to-end contracts of the isolated saved-agent library, including the real Factory graph."""
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from factory.entrypoints import recorder
from test_recorder_learning import edition, work_sample
from factory.domain.training_graph import project

BASE = "/api/pa/learn/"
LIB = BASE + "agents"


def browser():
    return TestClient(recorder.app, headers={"X-Recorder-Session": str(uuid4())})


@pytest.fixture
def catalog(monkeypatch):
    graph = edition()
    value = project(graph, graph)
    monkeypatch.setattr(recorder.learning.graph, "current", lambda: value)
    return value


def ok(response):
    assert response.status_code == 200, response.text
    return response.json()


def proof(client, catalog, reverse=False):
    data = work_sample(catalog)
    if reverse:
        data["steps"][-2] = "reverse"
        data["row"]["delta"] *= -1
    return ok(client.post(BASE + "workspace/check", json=data))["fingerprint"]


def review(client, catalog, reverse=False):
    return ok(client.post(LIB + "/review", json={"kind": "workspace", "fingerprint": proof(client, catalog, reverse)}))


def approval(result):
    return {"ticket": result["ticket"], "digest": result["spec"]["digest"], "approve": True,
            "title": "Đối soát mua hàng"}


@pytest.mark.parametrize("reverse", [False, True])
def test_verified_work_really_builds_tests_then_runs_again_with_another_po(catalog, reverse):
    client = browser()
    before = ok(client.get(BASE + "context"))
    tested = review(client, catalog, reverse)
    assert tested["phase"] == "TESTED" and tested["report"]["passed"]
    assert tested["report"]["rows"] != tested["report"]["changed"]
    assert {"Iris", "Nova", "Theo", "Zara"} <= {event["role"] for event in tested["events"]}
    assert tested["recipe"][-2] == ("reverse" if reverse else "forward")
    assert "PO-008" not in str(tested["spec"]["program"])
    assert ok(client.get(LIB))["agents"] == []
    save = approval(tested)
    assert client.post(LIB + "/save", json=save | {"approve": False}).status_code == 422
    assert client.post(LIB + "/save", json=save | {"digest": "0"*64}).status_code == 409
    result = ok(client.post(LIB + "/save", json=save))
    assert result["phase"] == "APPLIED" and result["receipt"]
    assert result == ok(client.post(LIB + "/save", json=save))
    assert result["events"][-1]["role"] == "Jude"
    path = LIB + "/" + result["id"]
    assert ok(client.get(path))["title"] == save["title"]
    assert len(ok(client.get(LIB))["agents"]) == 1
    sample = {"digest": save["digest"], "request": str(uuid4()), "batch": "sample"}
    original = ok(client.post(path + "/run", json=sample))
    assert original["receipt"] and len(original["rows"]) == 6
    assert next(r for r in original["rows"] if r["code"] == "PO-008")["delta"] == (-80_000 if reverse else 80_000)
    new = sample | {"request": str(uuid4()), "message": {"invoice": "TEST-92", "code": "PO-009", "billed": 79_350_000}}
    run = ok(client.post(path + "/run", json=new))
    assert run == ok(client.post(path + "/run", json=new))
    assert ok(client.get(LIB))["activity"][0]["invoice"] == {
        "invoice": "TEST-92", "code": "PO-009", "delta": 650_000 if reverse else -650_000}
    assert run["rows"] == [new["message"] | {"amount": 80_000_000, "delta": 650_000 if reverse else -650_000}]
    assert client.post(path + "/run", json=new | {"message": new["message"] | {"billed": 5}}).status_code == 409
    missing = new | {"request": str(uuid4()), "message": new["message"] | {"code": "PO-997"}}
    assert client.post(path + "/run", json=missing).status_code == 422
    assert len(ok(client.get(LIB))["activity"]) == 3
    assert ok(client.get(BASE + "context")) == before


def test_proofs_tickets_and_reads_are_scoped_and_reject_untrusted_changes(catalog):
    client, visitor = browser(), browser()
    claim = {"kind": "workspace", "fingerprint": proof(client, catalog)}
    assert visitor.post(LIB + "/review", json=claim).status_code == 409
    assert client.post(LIB + "/review", json=claim | {"sql": "SELECT 1"}).status_code == 422
    tested = ok(client.post(LIB + "/review", json=claim))
    save = approval(tested)
    assert visitor.post(LIB + "/save", json=save).status_code == 409
    assert client.post(LIB + "/save", json=save | {"title": " "}).status_code == 422
    assert client.post(LIB + "/save", json=save | {"approve": 1}).status_code == 422
    saved = ok(client.post(LIB + "/save", json=save))
    path = LIB + "/" + saved["id"]
    assert visitor.get(path).status_code == 404
    assert visitor.get(LIB).json() == {"agents": [], "activity": []}
    run = {"digest": save["digest"], "request": str(uuid4()), "batch": "sample"}
    assert visitor.post(path + "/run", json=run).status_code == 404
    assert visitor.post(path + "/remove", json={"digest": save["digest"]}).status_code == 404
    assert client.post(path + "/remove", json={"digest": "1"*64}).status_code == 409
    ok(client.post(path + "/remove", json={"digest": save["digest"]}))
    assert client.get(path).status_code == 404
    assert client.post(LIB + "/save", json=save).status_code == 409


def test_review_and_run_check_current_catalog(catalog):
    client = browser()
    left, right = review(client, catalog), review(client, catalog, True)
    saved = ok(client.post(LIB + "/save", json=approval(left)))
    catalog["revision"] = "1"*64
    assert client.post(LIB + "/save", json=approval(right)).status_code == 409
    payload = {"digest": saved["spec"]["digest"], "request": str(uuid4()), "batch": "sample"}
    assert client.post(LIB + "/" + saved["id"] + "/run", json=payload).status_code == 409
    assert len(ok(client.get(LIB))["activity"]) == 1


def test_concurrent_save_and_run_persist_across_reopen(catalog, monkeypatch, tmp_path):
    from factory.adapters.agent_store import AgentStore

    file = str(tmp_path / "test.sqlite")
    monkeypatch.setattr(recorder.agents, "store", AgentStore(file))
    client = browser()
    accepted = approval(review(client, catalog))
    with ThreadPoolExecutor(2) as pool:
        ids = list(pool.map(lambda _: ok(client.post(LIB + "/save", json=accepted))["id"], range(2)))
    assert ids[0] == ids[1]
    path = LIB + "/" + ids[0]
    payload = {"digest": accepted["digest"], "request": str(uuid4()), "batch": "changed"}
    with ThreadPoolExecutor(2) as pool:
        saved = list(pool.map(lambda _: ok(client.post(path + "/run", json=payload)), range(2)))
    assert saved[0] == saved[1]
    monkeypatch.setattr(recorder.agents, "store", AgentStore(file))
    assert ok(client.get(path))["latest"] == saved[0]
    assert len(ok(client.get(LIB))["activity"]) == 2
    assert ok(client.post(LIB + "/save", json=accepted))["id"] == ids[0]


def test_record_table_dont_execute_sql_or_trust_client_results(catalog):
    client = browser()
    data = {"kind": "table", "revision": catalog["revision"], "program": {"source": "orders", "steps": [
        {"skill": "filter", "args": ["amount", ">=", "180000000"]},
        {"skill": "sort", "args": ["amount", "desc"]},
        {"skill": "select", "args": ["code", "amount"]}]}}
    rejected = deepcopy(data)
    rejected["program"]["steps"][0]["args"][2] = "untrusted text"
    assert client.post(LIB + "/review", json=rejected).status_code == 422
    assert client.post(LIB + "/review", json=data | {"rows": []}).status_code == 422
    tested = ok(client.post(LIB + "/review", json=data))
    assert tested["report"]["rows"][0] == {"code": "PO-008", "amount": 240000000}
    saved = ok(client.post(LIB + "/save", json=approval(tested)))
    assert saved["recipe"] is None
    path = LIB + "/" + saved["id"]
    args = {"digest": saved["spec"]["digest"], "request": str(uuid4()), "batch": "sample"}
    assert ok(client.post(path + "/run", json=args))["rows"] == tested["report"]["rows"]
    assert client.post(path + "/run", json=args | {"message": work_sample(catalog)["message"]}).status_code == 422


def test_chat_snapshots_stay_grounded_and_drafts_need_current_approval(monkeypatch, catalog):
    client, visitor = browser(), browser()
    plan = {"source": "incidents", "steps": [{"skill": "filter", "args": ["acknowledged", ">", "15"]}]}
    body = {"locale": "vi", "message": "Lọc sự cố", "view": {"page": "assistant"}}

    def create(data, invoke):
        assert data["workspace"]["agent_count"] == 0
        assert invoke("propose_workflow", plan | {"title": "Sự cố", "intent": "create"})["awaiting_user_button"]
        return "Đã xem thử."

    monkeypatch.setattr(recorder.conversation.model, "reply", create)
    offer = ok(client.post(BASE + "chat", json=body))["proposal"]
    draft = ok(client.post(BASE + "adopt", json={"ticket": offer["ticket"]}))
    request = {"kind": "draft", "id": draft["id"], "version": draft["version"]}
    assert visitor.post(LIB + "/review", json=request).status_code == 409
    assert client.post(LIB + "/review", json=request | {"version": 2}).status_code == 409
    reviewed = ok(client.post(LIB + "/review", json=request))
    assert reviewed["spec"]["program"] == plan
    expired = ok(client.post(LIB + "/review", json=request))
    saved = ok(client.post(LIB + "/save", json=approval(reviewed) | {"title": "Sự cố"}))
    page = ok(client.get(LIB))
    assert page["draft"] == {"id": draft["id"], "version": draft["version"], "ready": True, "title": "Sự cố"}
    assert page["agents"][0]["fromDraft"] == {"id": draft["id"], "version": draft["version"]}
    ok(client.post(BASE + "forget", json={"id": draft["id"], "version": draft["version"]}))
    assert client.post(LIB + "/save", json=approval(expired)).status_code == 409
    payload = {"digest": saved["spec"]["digest"], "request": str(uuid4()), "batch": "sample"}
    result = ok(client.post(LIB + "/" + saved["id"] + "/run", json=payload))
    assert len(result["rows"]) == 2
    view = {"page": "agent", "saved": saved["id"], "receipt": result["receipt"]}

    def read(data, invoke):
        assert data["workspace"]["canvas_agent"]["program"] == plan
        assert invoke("read_results", {})["rows"] == result["rows"]
        return "Hai sự cố."

    monkeypatch.setattr(recorder.conversation.model, "reply", read)
    assert ok(client.post(BASE + "chat", json=body | {"view": view}))["proposal"] is None
    assert visitor.post(BASE + "chat", json=body | {"view": view}).status_code == 404
    assert client.post(BASE + "chat", json=body | {"view": view | {"receipt": str(uuid4())}}).status_code == 409
    path = LIB + "/" + saved["id"]
    newer = ok(client.post(path + "/run", json=payload | {"request": str(uuid4()), "batch": "changed"}))
    assert ok(client.get(path))["latest"] == newer
    assert client.post(BASE + "chat", json=body | {"view": view}).status_code == 409
    history = path + "?receipt=" + result["receipt"]
    assert ok(client.get(history))["latest"] == result
    assert visitor.get(history).status_code == 404
    assert client.get(path + "?receipt=" + str(uuid4())).status_code == 404
    assert ok(client.post(BASE + "chat", json=body | {"view": view | {"history_run": True}}))["proposal"] is None


def test_canvas_sign_change_is_a_tested_copy(catalog):
    client = browser()
    saved = ok(client.post(LIB + "/save", json=approval(review(client, catalog))))
    program = deepcopy(saved["spec"]["program"])
    program["steps"][0]["args"] = ["amount", "-", "$billed", "delta"]
    edit = {"kind": "variant", "id": saved["id"], "digest": saved["spec"]["digest"], "program": program}
    tested = ok(client.post(LIB + "/review", json=edit))
    assert tested["recipe"][-2] == "reverse"
    assert len(ok(client.get(LIB))["agents"]) == 1
    revised = ok(client.post(LIB + "/save", json=approval(tested) | {"title": "Đảo chiều"}))
    assert revised["id"] != saved["id"] and len(ok(client.get(LIB))["agents"]) == 2
    assert ok(client.get(LIB + "/" + saved["id"]))["recipe"][-2] == "forward"


def test_library_does_not_require_the_graph_but_writes_revalidate(catalog, monkeypatch):
    client = browser()
    approval_body = approval(review(client, catalog))
    saved = ok(client.post(LIB + "/save", json=approval_body))

    def unavailable():
        raise TimeoutError

    monkeypatch.setattr(recorder.learning.graph, "current", unavailable)
    assert ok(client.get(LIB))["agents"][0]["title"] == saved["title"]
    assert ok(client.get(LIB + "/" + saved["id"]))["spec"] == saved["spec"]
    payload = {"digest": saved["spec"]["digest"], "request": str(uuid4()), "batch": "sample"}
    assert client.post(LIB + "/" + saved["id"] + "/run", json=payload).status_code == 503
    assert len(ok(client.get(LIB))["activity"]) == 1


def test_graph_reader_retries_only_transient_reads(monkeypatch):
    from factory.adapters import training_graph as adapter

    monkeypatch.setattr(adapter, "sleep", lambda seconds: None)
    statuses = [503, 200, 403, 502, 503, 200]

    def get(url, **kwargs):
        assert kwargs["timeout"] <= 15 and not kwargs["trust_env"]
        return adapter.httpx.Response(statuses.pop(0), json={"revision": "fresh"},
                                      request=adapter.httpx.Request("GET", url))

    monkeypatch.setattr(adapter.httpx, "get", get)
    assert adapter.GraphCatalog().current() == {"revision": "fresh"}
    with pytest.raises(adapter.httpx.HTTPStatusError) as denied:
        adapter.GraphCatalog().current()
    assert denied.value.response.status_code == 403
    with pytest.raises(adapter.httpx.HTTPStatusError):
        adapter.GraphCatalog().current()
    assert statuses == [200]
