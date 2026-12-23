from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from factory.acb import records
from factory.adapters.models.teaching import GroundedProposal
from factory.application.ports.teaching import Suggestion
from factory.application.services.teaching import training_message
from factory.domain.sheets import Program, compile_sheet, execute
from factory.domain.training_graph import BINDINGS, LINKS, TABLES, identifier, project
from factory.entrypoints.recorder import app, learning
from factory.sovereign.teaching import executable

BASE = "/api/pa/learn/"
NEW = {"id": None, "version": 0}


def test_each_model_step_must_have_its_own_evidence():
    step = {"skill": "take", "args": ["2"]}
    proposal = {"state": "ready", "title": "Top", "reply": "OK", "choices": [], "source": "feeds"}
    with pytest.raises(ValidationError):
        GroundedProposal(**proposal, steps=[step])
    with pytest.raises(ValidationError):
        GroundedProposal(**proposal, steps=[step | {"evidence": []}])
    ready = GroundedProposal(**proposal, steps=[step | {"evidence": ["F2", "U1"]}]).suggestion()
    assert ready.steps[0].model_dump() == step and ready.evidence == [["F2", "U1"]]


def edition():
    graph = {"nodes": [], "edges": [], "more": False, "as_of": "test", "source": "NEO4J"}
    data = records()

    def node(uid):
        graph["nodes"].append({"id": uid, "version": "1", "revoked": False, "description": "do not forward"})

    def edge(src, rel, dst):
        graph["edges"].append({"source": src, "type": rel, "target": dst})

    for table in [*TABLES, "policies"]:
        for row in data[table]:
            src = identifier(table, row["code"])
            node(src)
            if table != "policies":
                edge(src, "REQUIRES", identifier("policies", row.get("policy", "HT-05")))
            for key, (rel, other) in LINKS.items():
                if key in row:
                    edge(src, rel, identifier(other, row[key]))
    for skill, tool in BINDINGS.values():
        node(skill)
        node(tool)
        edge(skill, "REQUIRES", tool)
    return graph


@pytest.fixture
def catalog(monkeypatch):
    graph = edition()
    value = project(graph, graph)
    monkeypatch.setattr(learning.graph, "current", lambda: value)
    return value


def program(source, *operations):
    return Program(source=source, steps=[{"skill": op, "args": list(args)} for op, *args in operations])


def test_published_budget_is_not_treated_as_a_phone_number(catalog):
    safe = training_message("Trên 100.000.000 đồng. Số 0901234567. secret: xx-test", catalog)
    assert "100,000,000" in safe and "0901234567" not in safe and "xx-test" not in safe


def test_revocations_and_join_edges():
    graph = edition()
    expected = project(graph, graph)
    graph["nodes"].append({"id": "Source:operational:private", "version": "1", "revoked": False})
    assert "do not forward" not in str(project(graph, graph))
    assert expected == project(graph, graph)
    graph["edges"].remove(next(e for e in graph["edges"] if e["type"] == "USES" and "INC" in e["source"]))
    assert not any(p["from"] == "incidents" for p in project(graph, graph)["paths"])
    next(n for n in graph["nodes"] if n["id"] == "Tool:join.keys@1")["revoked"] = True
    assert "join" not in project(graph, graph)["skills"]
    next(n for n in graph["nodes"] if "INC-002" in n["id"])["revoked"] = True
    assert "incidents" not in project(graph, graph)["tables"]
    next(n for n in graph["nodes"] if n["id"] == "Tool:results.show@1")["revoked"] = True
    with pytest.raises(ValueError, match="OUTPUT_UNAVAILABLE"):
        project(graph, graph)
    with pytest.raises(ValueError, match="INCOMPLETE_GRAPH"):
        project(graph | {"more": True}, graph)


def test_relational_operators_and_new_batch(catalog):
    p = program("incidents", ("filter", "acknowledged", ">", "15"), ("join", "service", "services"),
                ("sort", "acknowledged", "desc"), ("select", "code", "services.owner", "acknowledged"))
    before = deepcopy(catalog)
    compiled = compile_sheet(catalog, p)
    assert compiled["paths"][0]["relation"] == "USES"
    assert list(compiled["bindings"]) == ["incidents", "services"]
    assert [n["skill"] for n in compiled["nodes"]] == ["read", "filter", "join", "sort", "select", "output"]
    runtime = executable(p, catalog)
    assert runtime.invoke({"batch": "sample"})["sheet"]["rows"] == [
        {"code": "INC-004", "services.owner": "SRE", "acknowledged": 25},
        {"code": "INC-001", "services.owner": "DBA", "acknowledged": 17}]
    assert runtime.invoke({"batch": "changed"})["sheet"]["rows"] != execute(catalog, p).rows
    assert before == catalog


def test_batches_grouping_and_dedup(catalog):
    variances = program("batches", ("compute", "amount", "-", "$declared", "delta"),
                        ("filter", "delta", "!=", "0"))
    assert [r["delta"] for r in execute(catalog, variances).rows] == [-1, 8000000]
    grouped = program("requests", ("group", "vendor", "sum", "amount", "total"),
                      ("sort", "total", "desc"), ("take", "2"))
    assert execute(catalog, grouped).rows == [
        {"vendor": "SUP-02", "total": 717000000}, {"vendor": "SUP-01", "total": 562000000}]
    feeds = program("feeds", ("filter", "topic", "contains", "procure"), ("unique", "title"),
                    ("group", "publisher", "count", "*", "n"))
    assert execute(catalog, feeds).rows == [{"publisher": "Desk Procurement", "n": 2}]
    numeric = program("requests", ("filter", "amount", ">", "$budget"), ("select", "code"))
    assert execute(catalog, numeric).rows == [{"code": "PR-26-002"}]


@pytest.mark.parametrize("step", [
    ("join", "code", "vendors"), ("join", "service", "requests"), ("join", "service", "private"),
    ("email", "code"), ("select", "code", "code"), ("sort", "__proto__", "asc"),
    ("compute", "acknowledged", "/", "0", "ratio"), ("compute", "acknowledged", "-", "$service", "n"),
    ("compute", "acknowledged", "+", "1", "code"), ("take", "-1"), ("filter", "acknowledged", "=", "NaN"),
    ("group", "impact", "sum", "code", "n"), ("select", "code", "salary"),
])
def test_bad_programs_rejected(catalog, step):
    with pytest.raises(ValueError):
        compile_sheet(catalog, program("incidents", step))


def studio():
    return TestClient(app, headers={"X-Recorder-Session": str(uuid4())})


def rev(item):
    return {"id": item["id"], "version": item["version"]}


def post(c, path, payload):
    response = c.post(BASE + path, json=payload)
    assert response.status_code == 200, response.text
    return response.json()


STEPS = program("services", ("sort", "recovery", "desc"), ("take", "3"))
DEMO = {"locale": "vi", "consent": True, "actions": STEPS.model_dump(), "previous": NEW}


def ready(context):
    return Suggestion(state="ready", reply="OK", title="Top 3", choices=[], **STEPS.model_dump(),
                      evidence=[["A2"], ["A3"]]), {"model": "stub"}


def test_review_concurrency_receipts_and_pin_change(catalog, monkeypatch):
    monkeypatch.setattr(learning.teacher, "plan", ready)
    c = studio()
    draft = post(c, "interpret", DEMO)
    assert c.post(BASE + "interpret", json=DEMO).status_code == 409
    submit = {"draft": rev(draft), "job": NEW}
    job = post(c, "submit", submit)
    assert post(c, "submit", submit) == job
    assert studio().post(BASE + "submit", json=submit).status_code == 409
    assert c.post(BASE + "run", json={"job": rev(job), "batch": "sample"}).status_code == 409
    with ThreadPoolExecutor(2) as pool:
        replies = list(pool.map(lambda _: c.post(BASE + "advance",
                                                json={"job": rev(job), "action": "CONFIRM"}), range(2)))
    assert sorted(r.status_code for r in replies) == [200, 409]
    job = next(r.json() for r in replies if r.status_code == 200)
    for action in ("PROPOSE", "TEST", "APPROVE", "APPLY"):
        job = post(c, "advance", {"job": rev(job), "action": action})
        if action == "TEST":
            assert job["report"]["passed"] and all(job["report"]["checks"].values())
            assert not post(c, "run", {"job": rev(job), "batch": "sample"})["result"]["receipt"]
    assert job["phase"] == "APPLIED" and len(job["events"]) == 10
    run = {"job": rev(job), "batch": "changed"}
    first = post(c, "run", run)["result"]
    second = post(c, "run", run)["result"]
    assert first["rows"] == job["report"]["changed"] and first["rows"] != job["report"]["rows"]
    assert first["receipt"] == second["receipt"] and second["repeat"] and not first["repeat"]
    edited = run | {"edit": {"code": "VPC", "field": "recovery", "value": 400}}
    custom = post(c, "run", edited)["result"]
    assert custom["rows"][0]["code"] == "VPC" and custom["rows"][0]["recovery"] == 400
    assert post(c, "run", edited)["result"]["receipt"] == custom["receipt"] != first["receipt"]
    assert post(c, "run", run)["result"]["rows"] == first["rows"]
    for invalid in [{"field": "code"}, {"code": "unknown"}, {"value": -1}, {"value": "999"}]:
        assert c.post(BASE + "run", json=run | {"edit": edited["edit"] | invalid}).status_code == 422
    catalog["skills"]["output"] = {"id": "changed"}
    assert c.post(BASE + "run", json=run).status_code == 409


def test_questions_are_never_actions(catalog, monkeypatch):
    def clarify(context):
        return Suggestion(state="clarify", reply="How many?", title="", source="", steps=[], evidence=[],
                          choices=["Top 3", "Top 5"]), {}
    monkeypatch.setattr(learning.teacher, "plan", clarify)
    c = studio()
    draft = post(c, "interpret", DEMO)
    assert not draft["spec"]
    assert c.post(BASE + "submit", json={"job": NEW, "draft": rev(draft)}).status_code == 409
    assert post(c, "forget", rev(draft))["forgotten"]
    assert c.get(BASE + "context").json()["draft"] is None


def test_revise_and_forget_cannot_revive_previous_job(catalog, monkeypatch):
    monkeypatch.setattr(learning.teacher, "plan", ready)
    c = studio()
    first = post(c, "interpret", DEMO)
    old = post(c, "submit", {"draft": rev(first), "job": NEW})
    draft = post(c, "interpret", {"locale": "vi", "consent": True, "revise": True,
                                  "previous": rev(first), "message": "Giữ lại ba dòng đầu."})
    assert draft["version"] == 2
    assert not c.get(BASE + "context").json()["job"]
    post(c, "forget", rev(draft))
    assert c.post(BASE + "advance", json={"job": rev(old), "action": "CONFIRM"}).status_code == 409


def test_forged_evidence_consent_and_images(catalog, monkeypatch):
    c = studio()
    for payload in [{"consent": False}, {"frames": [{"ms": 33, "jpeg": "AbCd" * 35}]},
                    {"filename": "answer.mp4"}, {"actions": None}, {"revise": True}]:
        assert c.post(BASE + "interpret", json=DEMO | payload).status_code == 422

    def fake(context):
        answer, meta = ready(context)
        answer.evidence = [["F1"], ["F2"]]
        return answer, meta
    monkeypatch.setattr(learning.teacher, "plan", fake)
    assert c.post(BASE + "interpret", json=DEMO).status_code == 503
    assert c.get(BASE + "context").json()["draft"] is None


def test_a_second_audio_read_never_sees_the_first_number(monkeypatch):
    from factory.adapters.models import speech
    from factory.application.ports.teaching import Audio

    class Transcript:
        def raise_for_status(self):
            pass

        def json(self):
            return {"text": "Hơn 10 phút.", "logprobs": [{"logprob": -0.001}]}

    monkeypatch.setattr(speech, "authorization", lambda: {})
    monkeypatch.setattr(speech.httpx, "post", lambda *args, **kwargs: Transcript())
    requests = []

    def alternate(raw, locale):
        requests.append((raw[:4], locale))
        return "Hơn 15 phút."

    monkeypatch.setattr(speech, "second_read", alternate)
    data = Audio(locale="vi", audio=speech.as_wave(bytes(4800)), format="wav", consent=True)
    result = speech.OpenAIVoice().listen(data)
    assert requests == [(b"RIFF", "vi")]
    assert result["uncertain"] and result["text"] == "Hơn 10 phút." and result["alternative"] == "Hơn 15 phút."

    def timeout(raw, locale):
        raise TimeoutError

    monkeypatch.setattr(speech, "second_read", timeout)
    draft = speech.OpenAIVoice().listen(data)
    assert draft["check_failed"] and draft["uncertain"] and "verified_by" not in draft
