from base64 import b64encode
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from factory.acb import records
from factory.adapters.models.teaching import GroundedProposal
from factory.adapters.models.workflow_assistant import WorkflowAdvisor
from factory.application.ports.teaching import Demo, Findings, Suggestion
from factory.application.services.teaching import training_message
from factory.domain.sheets import Program, compile_sheet, execute
from factory.domain.training_graph import BINDINGS, LINKS, TABLES, identifier, project
from factory.entrypoints.recorder import app, conversation, learning
from factory.sovereign.teaching import compile_query, executable

BASE = "/api/pa/learn/"
NEW = {"id": None, "version": 0}


def table_planner(monkeypatch, make_plan):
    def respond(self, view, *, review=False, deadline=None):
        if review:
            return {"verdict": "pass", "issues": [], "question": ""}
        return make_plan(view["brief"], view["language"], view)

    monkeypatch.setattr(WorkflowAdvisor, "project", respond)


def test_invoice_sample_agrees_across_graph_recorder_workspace_and_sheets(catalog, monkeypatch):
    from factory.domain.workspace import orders
    from factory.entrypoints import pa_graph
    from factory.sovereign.recorder import ORDERS

    monkeypatch.setattr(pa_graph, "catalog", lambda: catalog)
    header, *rows = pa_graph.sample("sheets")["values"]
    sheet = next(dict(zip(header, row, strict=True)) for row in rows if row[0] == "PO-008")
    assert (sheet["invoice"], sheet["amount_kVND"], sheet["billed_kVND"]) == ("HD-008", 240_000, 240_080)
    for source in (catalog["tables"]["orders"]["rows"], ORDERS, orders(catalog)["orders"]):
        row = next(r for r in source if r["code"] == "PO-008")
        assert (row["invoice"], row["amount"], row["billed"]) == ("HD-008", 240_000_000, 240_080_000)

    # The workspace must also follow a different training edition without replacing its values.
    changed = deepcopy(catalog)
    next(r for r in changed["tables"]["orders"]["rows"] if r["code"] == "PO-008")["billed"] = 239_500_000
    assert next(r for r in orders(changed)["orders"] if r["code"] == "PO-008")["billed"] == 239_500_000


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


def test_recorded_dom_is_checked_before_it_reaches_the_model(catalog, monkeypatch):
    evidence = []

    def observe(context, frames):
        evidence.append(context["dom"])
        return Findings(observations=[{"fact": "Filter response time above 150.", "evidence": ["F1"]}],
                        unclear=[], candidates=["incidents"]), {}

    def plan(context):
        evidence.append(context["dom"])
        return Suggestion(state="ready", title="Filter incidents", reply="Filter the sample incidents.",
                          choices=[], source="incidents",
                          steps=[{"skill": "filter", "args": ["acknowledged", ">", "150"]}],
                          evidence=[["F1"]]), {}

    monkeypatch.setattr(learning.teacher, "observe", observe)
    monkeypatch.setattr(learning.teacher, "plan", plan)
    jpeg = b64encode(b"\xff\xd8\xff" + b"x" * 128 + b"\xff\xd9").decode()
    entered = {"type": "dom", "seq": 1, "ms": 40, "kind": "fill", "control": "value",
               "detail": {"field": "threshold", "value": "150", "table": "incidents",
                          "column": "acknowledged", "step": 0}}
    different_table = entered | {"seq": 2, "ms": 60, "detail": entered["detail"] | {"value": "$publisher"}}
    data = {"locale": "en", "consent": True, "previous": NEW, "frames": [{"ms": 100, "jpeg": jpeg}],
            "dom": [entered, different_table]}
    with pytest.raises(ValidationError, match="DOM_REQUIRES_FRAMES"):
        Demo.model_validate(data | {"frames": [], "message": "Filter the sample."})
    with pytest.raises(ValidationError, match="DOM_ORDER"):
        Demo.model_validate(data | {"dom": [different_table, entered]})
    private = entered | {"detail": {"field": "threshold", "value": "SYNTHETIC-OTP"}}
    with pytest.raises(ValidationError, match="INVALID_DOM_DETAIL"):
        Demo.model_validate(data | {"dom": [private]})

    draft = learning.interpret(uuid4(), Demo.model_validate(data))
    assert draft["suggestion"]["state"] == "ready"
    expected = [entered, {k: v for k, v in different_table.items() if k != "detail"}]
    assert evidence == [expected, expected]
    assert draft["refs"] == {"F1": {"ms": 100}}
    assert "dom" not in draft


def test_register_identity_is_visible_only_for_unambiguous_records(catalog):
    from factory.domain.training_graph import planner_context

    def metadata():
        return planner_context(catalog, "en", ["services"])["tables"]["services"]

    assert metadata()["unique_record_key"] == "code"
    rows = catalog["tables"]["services"]["rows"]
    original = rows[0]["code"]
    rows[0]["code"] = rows[1]["code"]
    assert "unique_record_key" not in metadata()
    rows[0]["code"] = " "
    assert "unique_record_key" not in metadata()
    rows[0]["code"] = original


def test_factory_register_checks_run_on_both_editions(catalog):
    from factory.domain.projects import TableDesign
    from factory.sovereign.table_projects import TableProject

    def verified(plan, required):
        design = TableDesign(**plan.model_dump(), required=required, business="table-analysis", title="Report")
        return TableProject.prepare(catalog, design, "Check the sample records", "en").check()

    reconciliation = verified(program(
        "batches",
        ("filter", "rows", "!=", "$expectedRows", "or", "amount", "!=", "$declared"),
        ("compute", "rows", "-", "$expectedRows", "missingOrExtra"),
        ("compute", "amount", "-", "$declared", "difference"),
        ("select", "code", "missingOrExtra", "difference"),
    ), ["rows", "expectedRows", "amount", "declared"])
    assert reconciliation["passed"]
    assert [(r["code"], r["missingOrExtra"], r["difference"]) for r in reconciliation["rows"]] == [
        ("LO-2612-02", -1, 0), ("LO-2612-03", 0, -1), ("LO-2612-04", 1, 8_000_000)]
    changed = reconciliation["inputs"]["changed"]["rows"]
    assert reconciliation["changed"] == [
        dict(code=r["code"], missingOrExtra=r["rows"]-r["expectedRows"], difference=r["amount"]-r["declared"])
        for r in changed if r["rows"] != r["expectedRows"] or r["amount"] != r["declared"]]

    incidents = verified(program(
        "incidents",
        ("join", "service", "services"),
        ("filter", "services.tier", "=", "1"),
        ("filter", "impact", "=", "outage"),
        ("compute", "acknowledged", ">", "15", "late"),
        ("select", "code", "acknowledged", "late"),
    ), ["acknowledged"])
    assert incidents["passed"]
    assert [(r["code"], r["acknowledged"], r["late"]) for r in incidents["rows"]] == [
        ("INC-001", 17, 1), ("INC-003", 10, 0), ("INC-006", 15, 0)]


def test_numeric_flags_and_compound_filters_are_generic(catalog):
    condition = program("services",
                        ("filter", "title", "contains", "vault", "OR", "recovery", "<=", "$lag"),
                        ("compute", "recovery", ">=", "$lag", "atLeast"),
                        ("select", "code", "atLeast"))
    catalog["tables"]["services"]["rows"] = [
        {"code": "A", "title": "Backup VAULT", "recovery": 4, "lag": 0},
        {"code": "B", "title": "Fallback", "recovery": 0, "lag": 4},
        {"code": "C", "title": "Primary", "recovery": 0, "lag": 0},
        {"code": "D", "title": "Other", "recovery": 5, "lag": 4}]
    assert execute(catalog, condition).rows == [
        {"code": "A", "atLeast": 1}, {"code": "B", "atLeast": 0}, {"code": "C", "atLeast": 1}]


@pytest.mark.parametrize("clause", [
    ("or", "unknown", "=", "x"), ("if", "tier", "=", "1"), ("or", "tier", "=", "$owner"),
    ("or", "tier", ">", "4", "or"), ("or", "tier", "contains", "1"),
])
def test_all_filter_clauses_must_validate_even_after_true(catalog, clause):
    with pytest.raises(ValueError):
        execute(catalog, program("services", ("filter", "tier", ">=", "0", *clause)))


@pytest.fixture
def isolated_worker(tmp_path):
    import json
    import subprocess
    import sys
    from pathlib import Path
    from factory.adapters import skill_worker, skill_sandbox

    class Worker:
        def evaluate(self, code, rows):
            data = json.dumps({"code": code, "rows": rows}).encode()
            result = subprocess.run([sys.executable, "-I", "-S", "-B", str(Path(skill_worker.__file__)), "--child"],
                                    input=data, cwd=tmp_path, env={}, capture_output=True, timeout=3, check=True)
            body = json.loads(result.stdout)
            if "error" in body:
                raise skill_sandbox.SandboxError(body["error"])
            return body["values"]

    return Worker()


@pytest.mark.parametrize("expr", ["import os", "return open('data')", "while True: pass",
                                  "return row.clear()", "return 'x' * 100", "return [1, 2]"])
def test_sandbox_rejects_unsupported_operations(isolated_worker, expr):
    with pytest.raises(ValueError):
        isolated_worker.evaluate("def transform(row):\n    " + expr, [{"amount": 21}])


@pytest.mark.parametrize("approve", [True, False])
def test_generated_skill_repairs_once_then_requires_exact_approval(
        catalog, isolated_worker, tmp_path, monkeypatch, approve, assessed):
    from factory.adapters.skill_store import SQLiteSkillStore
    from factory.application.services.extensions import Extensions
    from factory.entrypoints import recorder

    attempts = []

    class Writer:
        def write(self, spec, previous, error, timeout):
            assert "examples" not in spec and timeout > 0
            attempts.append((previous, error))
            if not previous:
                return "def transform(row):\n    return 'late'"
            assert "Example" in error
            return "def transform(row):\n    return 'late' if row['acknowledged'] > 15 else 'ok'"

    extensions = Extensions(Writer(), isolated_worker, SQLiteSkillStore(tmp_path / "queue.sqlite"))
    monkeypatch.setattr(recorder, "extensions", extensions)
    monkeypatch.setattr(recorder.projects, "extensions", extensions)
    client, other = pa_client(), pa_client()
    design = {"business": "table-analysis", "source": "incidents", "required": [], "title": "SLA",
              "steps": [{"skill": "select", "args": ["code", "sla"]}]}
    contract = dict(name="Label SLA", purpose="Over 15 minutes means late.", inputs=["acknowledged"],
                    output="sla", kind="text", examples=[dict(inputs=[x], expected=y)
                    for x, y in [("0", "ok"), ("15", "ok"), ("16", "late")]])

    def propose(brief, language, capabilities):
        existing = capabilities["skills"]["generated"]
        return {"design": design, **({"id": existing[0]["id"]} if existing else {"contract": contract})}

    table_planner(monkeypatch, propose)
    body = {"message": "Build a report for the sample incidents.", "locale": "en",
            "view": {"page": "assistant", "discovery": True}}
    request = {"brief": body["message"], "language": "en", "assessment": assessed(client, body["message"])}
    offer = client.post(BASE + "project/preview", json=request).json()
    review = offer["review"]
    assert offer["trace"]["nodes"] == ["Iris", "Ava", "Owen", "Atlas", "write_skill", "test_skill",
                                       "write_skill", "test_skill", "compile_plan", "preview_sandbox"]
    candidate = review["generated"]
    assert len(attempts) == 2 and len(candidate["failures"]) == 1
    assert candidate["actual"] == ["ok", "ok", "late"]
    project = dict(project=str(uuid4()), ticket=offer["ticket"], brief=body["message"], language="en")
    assert other.post(BASE + "project", json=project).status_code == 409
    assert client.post(BASE + "project", json=project | {"approval": review["approval"]}).status_code == 422
    assert client.post(BASE + "project", json=project).status_code == 409
    decision = dict(id=candidate["id"], digest=review["approval"]["digest"],
                    decision="approve" if approve else "reject")
    endpoint = BASE + "skills/decision"
    assert client.post(endpoint, json=decision | {"digest": "0" * 64}).status_code == 409
    assert other.post(endpoint, json=decision).status_code == 409
    assert client.post(endpoint, json=decision | {"code": "different"}).status_code == 422
    assert client.post(endpoint, json=decision).status_code == 200
    assert client.post(endpoint, json=decision).status_code == 200
    assert client.post(endpoint, json=decision | {"decision": "reject" if approve else "approve"}).status_code == 409
    if not approve:
        assert client.post(BASE + "project", json=project).status_code == 409
        assert client.get(BASE + "skills").json()["generated"] == []
        return
    built = client.post(BASE + "project", json=project).json()
    factory = built["factory"]
    assert factory["id"] == offer["ticket"] == built["trace"]["job"]
    assert built["trace"]["nodes"] == offer["trace"]["nodes"] + [
        "revalidate_plan", "Mia", "Kai", "Nova", "Theo", "Zara"]
    assert client.post(BASE + "project", json=project | {"project": str(uuid4())}).status_code == 409
    assert factory["phase"] == "TESTED" and "def transform" not in str(factory)
    run = dict(brief=body["message"], language="en", approval=factory["table"], digest=factory["digest"])
    assert other.post(BASE + "project/run", json=run).status_code == 409
    for batch in ("sample", "changed"):
        rows = client.post(BASE + "project/run", json=run | {"batch": batch}).json()
        assert [r["sla"] for r in rows["rows"]] == [
            "late" if r["acknowledged"] > 15 else "ok" for r in rows["values"]["step0"]]
    again = client.post(BASE + "project/preview", json=request).json()
    assert again["trace"]["decision"] == "REUSE" and "write_skill" not in again["trace"]["nodes"]
    reused = again["review"]
    assert reused["reused"] == "Label SLA" and len(attempts) == 2


def test_generated_skill_stops_after_two_repairs(catalog, isolated_worker, tmp_path):
    from factory.sovereign.factory_intake import FactoryIntake
    from factory.adapters.skill_store import SQLiteSkillStore
    from factory.application.services.extensions import Extensions
    from factory.domain.generated_skill import SkillContract
    from factory.domain.projects import TableDesign

    class Writer:
        calls = 0

        def write(self, *args):
            self.calls += 1
            return "def transform(row):\n    return -1"

    writer = Writer()
    service = Extensions(writer, isolated_worker, SQLiteSkillStore(tmp_path / "saved.sqlite"))
    plan = TableDesign(source="incidents", title="Label", business="table-analysis", steps=[], required=[])
    contract = SkillContract(name="Label", purpose="Return rounded hours", inputs=["acknowledged"],
                             output="hours", kind="number",
                             examples=[{"inputs": [str(60*i)], "expected": str(i)} for i in range(3)])
    candidate = {"design": plan.model_dump(), "contract": contract.model_dump()}
    with pytest.raises(ValueError, match="SKILL_TESTS_FAILED"):
        FactoryIntake("demo", "Test", "en", False, catalog, candidate, service)
    assert writer.calls == 3 and service.available("demo", catalog) == []


def test_pip_review_reuses_the_factory_sheet_graph_with_missing_and_zero(catalog, monkeypatch, assessed):
    client = pa_client()
    rows = catalog["tables"]["orders"]["rows"]
    rows[0]["billed"], rows[1]["amount"] = None, None
    rows[2]["billed"] = 0
    steps = [
        {"skill": "compute", "args": ["billed", "-", "$amount", "delta"]},
        {"skill": "filter", "args": ["delta", "!=", "0"]},
        {"skill": "select", "args": ["code", "invoice", "billed", "amount", "delta"]},
    ]
    design = dict(source="orders", title="PO review", business="invoice-reconciliation",
                  required=["billed", "amount"], steps=steps)
    skills = client.get(BASE + "skills").json()
    assert skills["execution"]["studio"]["filter"] == "keyword match only"
    assert "!=" in skills["execution"]["sheet"]["filter"]["usage"]
    assert "invoice-reconciliation" in skills["business"]
    message = "Review the sample. " * 90 + "Exclude equal amounts. Keep missing values separate."

    def propose(data, invoke):
        from factory.adapters.models.conversation import tools
        assert "skills" not in data and "instructions" not in str(data["capabilities"])
        names = {x["name"] for x in tools(data)}
        for tool in ("prepare_table", "prepare_extension", "reuse_extension", "propose_workflow"):
            assert tool not in names and "error" in invoke(tool, {"design": design})
        assert "error" in invoke("query_table", {"source": "orders", "steps": steps})
        return invoke("prepare_query", dict(stage="ready", choices=[], brief="$request", reply="Check."))["reply"]

    planned = []

    def architect(brief, language, capabilities):
        assert capabilities["skills"] == skills
        planned.append(brief)
        return {"design": design}

    monkeypatch.setattr(conversation.model, "reply", propose)
    table_planner(monkeypatch, architect)
    answer = client.post(BASE + "chat", json={"locale": "en", "message": message,
                         "view": {"page": "assistant", "discovery": True}}).json()
    assert answer["discovery"] == {"stage": "ready", "choices": [], "brief": message}
    assert planned == [message]
    request = {"brief": message, "language": "en", "assessment": answer["assessment"]["id"]}
    assert client.post(BASE + "project/preview", json=request | {"design": design}).status_code == 422
    offer = client.post(BASE + "project/preview", json=request).json()
    assert offer["review"]["exceptions"] == 2 and offer["trace"]["phase"] == "PROPOSE"
    body = dict(brief=message, language="en", project=str(uuid4()), ticket=offer["ticket"])
    assert client.post(BASE + "project", json=body | {"brief": message + " Changed"}).status_code == 409
    draft = client.post(BASE + "project", json=body).json()
    assert draft == client.post(BASE + "project", json=body).json()
    assert draft["factory"]["phase"] == "TESTED"
    assert draft["factory"]["table"]["design"] == design
    assert len(draft["checkpoints"]) == 9
    assert planned == [message] and draft["trace"]["decision"] == "COMPOSE"
    assert offer["ticket"] == draft["factory"]["id"]
    run = dict(brief=message, language="en", approval=offer["review"]["approval"], digest=draft["factory"]["digest"])
    result = client.post(BASE + "project/run", json=run).json()
    assert result["columns"] == steps[-1]["args"]
    assert result["exceptions"] == [{"row": rows[0], "missing": ["billed"]},
                                     {"row": rows[1], "missing": ["amount"]}]
    assert [(r["code"], r["delta"]) for r in result["rows"]] == [
        (r["code"], r["billed"] - r["amount"]) for r in rows[2:] if r["amount"] != r["billed"]]
    assert result["rows"][0]["billed"] == 0
    assert client.post(BASE + "project/run", json=run | {"digest": "0" * 64}).status_code == 409
    catalog["skills"]["compute"]["id"] = "sheet.compute@2"
    assert client.post(BASE + "project", json=body).status_code == 409
    assert client.post(BASE + "project/run", json=run).status_code == 409


def test_pip_generic_program_uses_another_source_and_rejects_invalid_fields(catalog, monkeypatch, assessed):
    client = pa_client()
    design = {"business": "table-analysis", "source": "incidents", "required": ["acknowledged"],
              "title": "Delayed incidents", "steps": [
                  {"skill": "filter", "args": ["acknowledged", ">", "15"]},
                  {"skill": "select", "args": ["code", "acknowledged"]}]}

    for bad in ({"business": "../unsafe"}, {"required": ["unknown"]}, {"source": "absent"}):
        table_planner(monkeypatch, lambda *_: {"design": design | bad})
        assert "could not verify" in assessed(client, "Find slow responses.", blocked=True)
    table_planner(monkeypatch, lambda *_: {"design": design})
    request = {"brief": "Find slow responses.", "language": "en", "assessment": assessed(client, "Find slow responses.")}
    offer = client.post(BASE + "project/preview", json=request).json()
    assert offer["review"]["count"] == 2
    assert offer["review"]["exceptions"] == 0
    assert offer["review"]["columns"] == ["code", "acknowledged"]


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
    runtime = executable(compile_query(compiled, catalog), catalog)
    assert runtime.invoke({"source": {"batch": "sample"}})["result"]["rows"] == [
        {"code": "INC-004", "services.owner": "SRE", "acknowledged": 25},
        {"code": "INC-001", "services.owner": "DBA", "acknowledged": 17}]
    assert runtime.invoke({"source": {"batch": "changed"}})["result"]["rows"] != execute(catalog, p).rows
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


def test_numbers_require_confirmation_after_one_audio_read(monkeypatch):
    from factory.adapters.models import speech
    from factory.application.ports.teaching import Audio

    calls = []

    def transcribe(fmt, raw, locale):
        calls.append((fmt, raw[:4], locale))
        return "Hơn 10 phút."

    monkeypatch.setattr(speech, "transcribe", transcribe)
    data = Audio(locale="vi", audio=speech.as_wave(bytes(4800)), format="wav", consent=True)
    result = speech.VoiceAdapter().listen(data)
    assert calls == [("wav", b"RIFF", "vi")]
    assert result == {"text": "Hơn 10 phút.", "model": speech.ASR, "uncertain": True}


def pa_client():
    client = TestClient(app)
    client.headers["X-Recorder-Session"] = str(uuid4())
    return client


def test_workspace_demo_is_separate_from_personal_memory(catalog, monkeypatch):
    from factory.adapters.models.conversation import tools
    client = pa_client()
    chat = {"locale": "en", "message": "Temporary sample PIPE-423", "preferences": ["My private note"],
            "view": {"page": "workspace", "workspaceDemo": "supplier"}}

    def propose(data, invoke):
        assert data["workspace_demo"] == "supplier" and data["preferences"] == []
        assert all(tool["name"] != "suggest_memory" for tool in tools(data))
        assert "error" in invoke("suggest_memory", {"action": "remember", "text": "Temporary sample"})
        offer = {"source": "incidents", "steps": [{"skill": "filter", "args": ["acknowledged", ">", "15"]}],
                 "title": "Incidents", "intent": "create"}
        assert invoke("propose_workflow", offer)["awaiting_user_button"]
        return "A temporary response"

    monkeypatch.setattr(conversation.model, "reply", propose)
    result = client.post(BASE + "chat", json=chat).json()
    assert result["memory"] is None
    ticket = result["proposal"]["ticket"]
    assert "PIPE-423" not in str(conversation.pending[ticket].draft)
    adopted = client.post(BASE + "adopt", json={"ticket": ticket})
    assert adopted.status_code == 200 and "PIPE-423" not in adopted.text
    chat["view"]["page"] = "assistant"
    assert client.post(BASE + "chat", json=chat).status_code == 422


def test_readonly_conversation_and_reviewed_workflow(catalog, monkeypatch):
    client = pa_client()
    chat = {"locale": "vi", "message": "Lọc sự cố trên 15 phút", "view": {"page": "canvas"}}
    program = {"source": "incidents", "steps": [{"skill": "filter", "args": ["acknowledged", ">", "15"]}]}

    def propose(data, invoke):
        assert invoke("query_table", program)["rows"][0]["code"] == "INC-001"
        assert invoke("graph_details", {"source": "incidents"})["rules"]
        assert "error" in invoke("arbitrary", {"command": "noop"})
        assert "error" in invoke("read_connector", {"name": "rest", "url": "unauthorized"})
        assert "error" in invoke("suggest_memory", {"action": "remember", "text": "password: test"})
        assert invoke("suggest_memory", {"action": "remember", "text": "Gọi mình là Lan"})["awaiting_user_button"]
        assert invoke("propose_workflow", program | {"title": "Sự cố", "intent": "create"})["awaiting_user_button"]
        return "Đã chuẩn bị"

    monkeypatch.setattr(conversation.model, "reply", propose)
    result = client.post(BASE + "chat", json=chat).json()
    assert result["proposal"]["count"] == 2 and result["memory"]["text"] == "Gọi mình là Lan"
    assert client.get(BASE + "context").json()["draft"] is None
    adopt = {"ticket": result["proposal"]["ticket"]}
    assert pa_client().post(BASE + "adopt", json=adopt).status_code == 409
    sibling = client.post(BASE + "chat", json=chat).json()["proposal"]
    draft = client.post(BASE + "adopt", json=adopt).json()
    assert client.post(BASE + "adopt", json=adopt).status_code == 409
    assert client.post(BASE + "adopt", json={"ticket": sibling["ticket"]}).status_code == 409
    current = {"id": draft["id"], "version": 1}
    job = client.post(BASE + "submit", json={"draft": current, "job": NEW}).json()
    for action in ("CONFIRM", "PROPOSE", "TEST", "APPROVE", "APPLY"):
        command = {"job": {"id": job["id"], "version": job["version"]}, "action": action}
        job = client.post(BASE + "advance", json=command).json()
    j = {"id": job["id"], "version": job["version"]}
    view = {"page": "review", "draft": current, "job": j, "batch": "sample"}
    question = dict(chat, view=view, message="Mã nào?", preferences=["Gọi mình là Lan"])
    edit = {"field": "acknowledged", "code": "INC-006", "value": 99}
    run = {"job": j, "batch": "sample", "edit": edit}
    receipt = client.post(BASE + "run", json=run).json()["result"]["receipt"]
    assert receipt
    before = client.get(BASE + "context").json()

    def ask(data, invoke):
        assert data["preferences"] == ["Gọi mình là Lan"]
        table = invoke("read_results", {})
        assert table["label"] == "tested" and len(table["rows"]) == 2
        return "INC-001 và INC-004"

    monkeypatch.setattr(conversation.model, "reply", ask)
    assert client.post(BASE + "chat", json=question).json()["proposal"] is None

    def edited(data, invoke):
        rows = invoke("read_results", {})
        assert rows["saved"] and any(r["acknowledged"] == 99 for r in rows["rows"])
        return "99"

    monkeypatch.setattr(conversation.model, "reply", edited)
    assert client.post(BASE + "chat", json=dict(question, view=view | {"edit": edit})).json()["reply"] == "99"
    assert client.get(BASE + "context").json() == before
    assert pa_client().post(BASE + "chat", json=question).status_code == 409
    assert client.post(BASE + "chat", json=dict(question, view=view | {"rows": []})).status_code == 422


def test_pa_interview_keeps_query_and_recorder_separate(catalog, monkeypatch, assessed):
    client = pa_client()
    base = {"locale": "en", "message": "List our two most recent incidents.", "view": {"page": "assistant"}}
    plan = {"source": "incidents", "intent": "create", "title": "Two", "steps": [{"skill": "take", "args": ["2"]}]}
    question = {"stage": "clarify", "choices": ["Manual entry", "Import CSV"], "brief": ""}
    reply = "I'd start with manual entry so staff can review each quote. How should quotes come in?"

    def preview(data, invoke):
        assert "error" in invoke("prepare_query", {**question, "reply": reply})
        assert invoke("propose_workflow", plan)["awaiting_user_button"]
        return "Preview"

    monkeypatch.setattr(conversation.model, "reply", preview)
    old = client.post(BASE + "chat", json=base).json()
    assert not old.get("discovery")
    client.post(BASE + "adopt", json={"ticket": old["proposal"]["ticket"]}).raise_for_status()
    before = client.get(BASE + "context").json()
    view = {"page": "assistant", "discovery": True}

    def interview(data, invoke):
        assert data["workspace"]["recorder_draft"] is None
        assert data["workspace"]["review"] is None
        assert invoke("read_results", {}) == {"label": "no_visible_rows"}
        assert "error" in invoke("propose_workflow", plan)
        assert "error" in invoke("approve", {})
        assert invoke("prepare_query", {**question, "reply": reply})["reply"] == reply
        return reply

    monkeypatch.setattr(conversation.model, "reply", interview)
    message = "Can you help me create an agent to track our suppliers' quote deadlines?"
    result = client.post(BASE + "chat", json={**base, "message": message, "view": view}).json()
    assert result["discovery"]["stage"] == "clarify" and result["proposal"] is None
    assert "Import CSV" not in result["discovery"]["choices"]
    assert result["discovery"] == {"stage": "clarify", "choices": [], "brief": ""}
    assert "id" not in result["assessment"] and "input" in result["assessment"]["blockers"]
    assert result["reply"].strip()
    assert client.get(BASE + "context").json() == before
    for page in ("canvas", "agent", "workspace", "review"):
        assert client.post(BASE + "chat", json={**base, "view": {**view, "page": page}}).status_code == 422


def test_pa_interview_reads_samples_and_returns_one_standalone_brief(catalog, monkeypatch, assessed):
    import json

    from factory.adapters.models import conversation as adapter

    client = pa_client()
    first = "Tạo agent theo dõi các sự cố phản hồi chậm giúp mình."
    answer = "Mình đề xuất tính cả mốc 15 phút để tránh bỏ sót. Bạn chọn ngưỡng nào?"
    decision = {"stage": "clarify", "choices": ["Từ 15 phút", "Trên 15 phút"], "brief": ""}
    brief = ("Tạo agent đọc bảng sự cố mẫu khi chạy thủ công. Giữ các sự cố mất trên 15 phút để xác nhận, "
             "sắp xếp giảm dần theo thời gian đó. Hiển thị mã sự cố và số phút trong bảng để người dùng rà soát.")
    offer = {"stage": "ready", "choices": [], "brief": brief}
    intro = "Mình giữ điều kiện trên 15 phút. Bạn xem lại yêu cầu trước khi mở Query nhé."
    body = {"view": {"page": "assistant", "discovery": True}, "locale": "vi",
            "message": "Trên 15 phút, sắp giảm dần. Chạy tay trên dữ liệu mẫu, chỉ cần bảng mã và số phút.",
            "history": [{"user": first, "assistant": answer, "discovery": decision}]}
    calls = []

    def complete(endpoint, **payload):
        assert endpoint == "responses" and not payload["store"]
        names = {item["name"] for item in payload["tools"]}
        assert "prepare_query" in names and "propose_workflow" not in names
        messages = payload["input"]
        assert json.loads(messages[0]["content"])["conversation"] == body["history"]
        calls.append(payload["tool_choice"])
        if len(calls) == 1:
            name = "query_table"
            args = {"source": "incidents"}
            assert "steps" not in str(payload["tools"])
            assert "operators" not in json.loads(messages[0]["content"])["graph"]
        else:
            assert len(json.loads(messages[-1]["output"])["rows"]) > 0
            name = "prepare_query"
            args = {**offer, "reply": intro}
        output = [{"type": "function_call", "name": name, "arguments": json.dumps(args), "call_id": name}]
        return {"status": "completed", "output": output}, {}

    monkeypatch.setattr(adapter, "call", complete)
    table_planner(monkeypatch, lambda *_: {"design": {
        "title": "Incidents", "business": "table-analysis", "required": [], "source": "incidents",
        "steps": [{"skill": "filter", "args": ["acknowledged", ">", "15"]},
                  {"skill": "sort", "args": ["acknowledged", "desc"]},
                  {"skill": "select", "args": ["code", "acknowledged"]}]}})
    result = client.post(BASE + "chat", json=body).json()
    assert result["discovery"] == offer and result["reply"] == intro
    assert result["proposal"] is None and result["memory"] is None
    assert [t["name"] for t in result["tools"]] == ["query_table", "prepare_query"]
    assert len(calls) == 2
    assert client.get(BASE + "context").json()["draft"] is None


def test_pa_discovery_free_chat_and_invalid_offers(catalog, monkeypatch, neutral_review):
    client = pa_client()
    body = {"view": {"page": "assistant", "discovery": True}, "locale": "en",
            "message": "What is a histogram?",
            "history": [{"user": "Let's drop that idea.", "assistant": "Sure.",
                         "discovery": {"stage": "ready", "choices": [], "brief": "Please use test@example.org."}}]}

    def explain(data, invoke):
        assert "test@example.org" not in str(data["conversation"])
        valid = {"stage": "ready", "choices": [], "brief": "Create a manual tracker.", "reply": "Review this."}
        for invalid in ({"brief": ""}, {"brief": "x" * 16001}, {"choices": ["auto"]}, {"stage": "clarify"},
                        {"stage": "clarify", "brief": "", "choices": ["A", "a"]},
                        {"brief": "Use test@example.org."}, {"desk": "wrong"}, {"approve": True}):
            assert "error" in invoke("prepare_query", {**valid, **invalid})
        return "A histogram groups numerical values into ranges and shows their frequencies."

    monkeypatch.setattr(conversation.model, "reply", explain)
    result = client.post(BASE + "chat", json=body).json()
    assert result["proposal"] is None and result["discovery"] is None
    assert result["reply"].startswith("A histogram") and not result["tools"]


def test_pa_model_tool_loop_stays_stateless(monkeypatch):
    from factory.adapters.models import conversation as adapter

    calls = []

    def answer(path, **payload):
        assert path == "responses" and payload["store"] is False
        calls.append(payload["tool_choice"])
        if len(calls) == 1:
            out = [{"type": "function_call", "name": "read_results", "arguments": "{}", "call_id": "test"}]
        else:
            assert payload["input"][-1]["call_id"] == "test"
            out = [{"type": "message", "content": [{"type": "output_text", "text": "Chào bạn"}]}]
        return {"status": "completed", "output": out}, {}

    monkeypatch.setattr(adapter, "call", answer)
    data = {"graph": {"tables": {"incidents": {}}}}
    assert adapter.StudioConversation().reply(data, lambda name, args: {"rows": []}) == "Chào bạn"
    assert len(calls) == 2


def test_pip_extended_budget_reserves_final_answer_after_twelve_tools(monkeypatch):
    from factory.adapters.models import conversation as adapter

    choices, invoked = [], []
    text = "Kiểm tra. " * 500

    def call(path, **payload):
        assert path == "responses" and payload["max_output_tokens"] == 12_000
        assert 0 < payload["request_timeout"] <= 120
        choices.append(payload["tool_choice"])
        if payload["tool_choice"] == "auto":
            output = [{"type": "function_call", "name": "read_results", "arguments": "{}",
                       "call_id": str(len(choices))}]
        else:
            output = [{"type": "message", "content": [{"type": "output_text", "text": text}]}]
        return {"status": "completed", "output": output}, {}

    monkeypatch.setattr(adapter, "call", call)
    model = adapter.StudioConversation()
    data = {"graph": {"tables": {"orders": {}}}}
    assert model.reply(data, lambda name, args: invoked.append(name) or {"rows": []}) == text.strip()
    assert invoked == ["read_results"] * 12
    assert choices == ["auto"] * 12 + ["none"]


def test_pip_recent_context_keeps_long_turns_without_sending_memory_to_demo(monkeypatch, catalog, assessed):
    client = pa_client()
    history = [{"user": f"Question {i}", "assistant": "A" * 3210} for i in range(48)]
    body = {"locale": "vi", "view": {"page": "assistant", "discovery": True},
            "message": "Review these decisions.", "history": history}

    def explain(data, invoke):
        assert data["conversation"] == history
        return invoke("prepare_query", {"stage": "ready", "reply": "B" * 4200, "brief": "C" * 1600,
                                        "choices": []})["reply"]

    monkeypatch.setattr(conversation.model, "reply", explain)
    table_planner(monkeypatch, lambda *_: {"design": {
        "title": "Incidents", "business": "table-analysis", "source": "incidents",
        "required": [], "steps": [{"skill": "select", "args": ["code"]}]}})
    response = client.post(BASE + "chat", json=body)
    assert response.json()["reply"] == "B" * 4200
    assert client.post(BASE + "chat", json=body | {"history": history + history[:1]}).status_code == 422


def test_pa_proposal_expires_and_adopts_at_most_once(monkeypatch, catalog):
    from factory.application.ports.teaching import Revision
    from factory.domain.conversation import Chat
    from factory.sovereign.recorder import Conflict

    sid = uuid4()
    chat = Chat(locale="en", message="Create a workflow", view={"page": "home"})

    def propose(data, invoke):
        step = {"source": "incidents", "intent": "create", "title": "Top", "steps": [{"skill": "take", "args": ["2"]}]}
        assert invoke("propose_workflow", step)["awaiting_user_button"]
        return "Review the preview"

    monkeypatch.setattr(conversation.model, "reply", propose)
    def ticket():
        return conversation.reply(sid, chat)["proposal"]["ticket"]

    expired = ticket()
    conversation.pending[expired].expires = 0
    with pytest.raises(Conflict):
        conversation.adopt(sid, expired)
    stale = ticket()
    current = ticket()
    def apply(_):
        try:
            return conversation.adopt(sid, current)["id"]
        except Conflict:
            return None

    with ThreadPoolExecutor(max_workers=2) as pool:
        result = list(pool.map(apply, range(2)))
    assert sum(r is not None for r in result) == 1
    with pytest.raises(Conflict):
        conversation.adopt(sid, stale)
    draft = learning.context(sid)["draft"]
    learning.forget(sid, Revision(id=draft["id"], version=1))
    assert learning.context(sid)["draft"] is None


def test_pa_failed_response_keeps_existing_draft(catalog, monkeypatch):
    from factory.application.services.conversation import selection
    from factory.domain.conversation import View

    j = {"id": "active", "version": 1}
    job = j | {"result": None, "report": {"rows": ["old"], "changed": ["new"]}}
    page = View(page="review", job=j, batch="changed")
    assert selection(page, None, job)["rows"] == ["new"]
    changed = View(page="review", job=j, edit={"code": "case", "field": "lag", "value": 123})
    assert selection(changed, None, job) == {"label": "edit_not_run", "batch": "changed"}
    client = pa_client()
    message = {"message": "Show top 2", "view": {"page": "home"}, "locale": "en"}
    def create(data, invoke):
        invoke("propose_workflow", {"source": "incidents", "intent": "create", "title": "Top",
                                    "steps": [{"skill": "take", "args": ["2"]}]})
        return "Preview"

    monkeypatch.setattr(conversation.model, "reply", create)
    proposal = client.post(BASE + "chat", json=message).json()["proposal"]
    client.post(BASE + "adopt", json={"ticket": proposal["ticket"]}).raise_for_status()
    before = client.get(BASE + "context").json()
    def broken(data, invoke):
        raise TimeoutError
    monkeypatch.setattr(conversation.model, "reply", broken)
    assert client.post(BASE + "chat", json=message).status_code == 503
    assert client.get(BASE + "context").json() == before


@pytest.mark.parametrize(("status", "count"), [(429, 2), (503, 2), (400, 1)])
def test_pa_bounded_retries(monkeypatch, status, count):
    from time import monotonic

    import httpx

    from factory.adapters.models import conversation as adapter

    attempted = []
    def reject(*args, **kwargs):
        attempted.append(1)
        httpx.Response(status, request=httpx.Request("POST", "https://example.test")).raise_for_status()
    monkeypatch.setattr(adapter, "call", reject)
    monkeypatch.setattr(adapter, "sleep", lambda _: None)
    with pytest.raises(httpx.HTTPStatusError):
        adapter.respond(monotonic() + 60)
    assert len(attempted) == count


def work_sample(catalog):
    return {"revision": catalog["revision"],
            "steps": ["read", "search", "lookup", "price", "invoice", "po", "billed", "amount", "forward", "save"],
            "message": {"invoice": "HD-986", "code": "PO-008", "billed": 234000000},
            "row": {"invoice": "HD-986", "code": "PO-008", "billed": 234000000, "amount": 240000000, "delta": -6000000}}


def test_public_walkthrough_checks_rows_without_retaining_agent_training(catalog, monkeypatch):
    client = pa_client()
    session = UUID(client.headers["X-Recorder-Session"])
    data = work_sample(catalog)
    monkeypatch.setattr("factory.entrypoints.recorder.PUBLIC", True)
    result = client.post(BASE + "workspace/check", json=data)
    assert result.status_code == 200 and result.json()["row"] == data["row"]
    assert not learning.current(session).verified
    data["row"]["delta"] += 1
    assert client.post(BASE + "workspace/check", json=data).status_code == 422


def test_workspace_rebind_reorder_reverse_and_isolation(catalog):
    client = pa_client()
    before = client.get(BASE + "context").json()
    source = client.get(BASE + "workspace/orders").json()
    assert len(source["orders"]) == 6 and source["revision"] == catalog["revision"]
    assert not any("email" in row or "token" in row for row in source["orders"])
    data = work_sample(catalog)
    def check():
        response = client.post(BASE + "workspace/check", json=data)
        assert response.status_code == 200
        return response.json()
    first = check()
    assert first["row"] == data["row"] and first == check()
    data["steps"] = ["read", "billed", "po", "invoice", "search", "lookup", "price", "amount", "reverse", "save"]
    data["row"]["delta"] = 6000000
    assert check()["fingerprint"] != first["fingerprint"]
    data["message"].update(invoice="DEMO-32", code="PO-009", billed=80000001)
    data["row"] = data["message"] | {"amount": 80000000, "delta": -1}
    assert check()["row"] == data["row"]
    assert client.get(BASE + "context").json() == before


@pytest.mark.parametrize("bad", ["revision", "steps", "duplicate", "script", "invoice", "negative", "amount",
                                 "missing", "formula", "foreign", "injection"])
def test_workspace_refuses_unverified_rows(catalog, bad):
    client = pa_client()
    data = work_sample(catalog)
    if bad == "revision":
        data["revision"] = "f" * 64
    elif bad == "steps":
        data["steps"][1:3] = ["lookup", "search"]
    elif bad == "duplicate":
        data["steps"][2] = "search"
    elif bad == "script":
        data["steps"][-1] = "submit"
    elif bad == "invoice":
        data["row"]["invoice"] = "HD-999"
    elif bad == "negative":
        data["message"]["billed"] = -100
    elif bad == "amount":
        data["row"]["amount"] = 0
    elif bad == "missing":
        data["message"]["code"] = "PO-776"
    elif bad == "formula":
        data["steps"][-2] = "reverse"
    elif bad == "foreign":
        data["url"] = "example"
    else:
        data["message"]["invoice"] = "=1+2"
    response = client.post(BASE + "workspace/check", json=data)
    assert response.status_code == (409 if bad == "revision" else 422)


@pytest.mark.parametrize("reverse", [False, True])
def test_query_recording_shared_release_and_new_message(catalog, monkeypatch, reverse):
    left, right = ("amount", "$billed") if reverse else ("billed", "$amount")
    steps = program("orders", ("compute", left, "-", right, "result"))
    demo = DEMO | {"actions": steps.model_dump()}

    def propose(context):
        return Suggestion(state="ready", reply="OK", title="Delta", choices=[], **steps.model_dump(),
                          evidence=[["A2"]]), {"model": "stub"}

    monkeypatch.setattr(learning.teacher, "plan", propose)
    c = studio()
    draft = post(c, "interpret", demo)
    project = {"id": str(uuid4()), "digest": draft["spec"]["digest"]}
    body = {"draft": rev(draft), "job": NEW, "project": project}
    assert c.post(BASE + "submit", json=body | {"project": project | {"digest": "0"*64}}).status_code == 409
    job = post(c, "submit", body)
    assert job["trace"]["project"] == project["id"]
    task = work_sample(catalog)
    plan = {"job": job["id"], "revision": task["revision"], "demonstration": job["factory"]["recipe"],
            "message": task["message"], "duplicate": False}
    assert c.post(BASE + "workspace/plan", json=plan).status_code == 409
    for action in ["CONFIRM", "PROPOSE", "TEST", "APPROVE", "APPLY"]:
        job = post(c, "advance", {"job": rev(job), "action": action})
    assert job["phase"] == "APPLIED" and job["events"][-1]["role"] == "Jude"
    run = post(c, "run", {"job": rev(job), "batch": "sample"})
    assert next(r for r in run["result"]["rows"] if r["code"] == "PO-008")["result"] == (-80000 if reverse else 80000)
    assert studio().post(BASE + "workspace/plan", json=plan).status_code == 409
    replay = post(c, "workspace/plan", plan)
    assert replay["factory"]["release"] == job["factory"]["release"]
    assert replay["factory"]["digest"] == job["factory"]["digest"]
    assert replay["row"]["delta"] == (6000000 if reverse else -6000000)
    assert replay["row"]["invoice"] == task["message"]["invoice"]


def test_factory_workspace_pins_a_release_and_checks_run_scope(catalog):
    client = pa_client()
    task = work_sample(catalog)
    body = dict(revision=task["revision"], demonstration=task["steps"], message=task["message"], duplicate=False)
    path = BASE + "workspace/"
    plan = client.post(path + "plan", json=body)
    assert plan.status_code == 200, plan.text
    reply = plan.json()
    assert reply["factory"]["release"] == "d19d10af-bf21-4aaf-ba78-cb532e264139"
    assert reply["row"] == task["row"]
    check = task | {"run": reply["requestId"]}
    assert pa_client().post(path + "check", json=check).status_code == 409
    canvas = path + "canvas/" + check["run"]
    assert client.get(canvas).status_code == 409
    assert client.post(path + "check", json=check).json()["program"] == reply["factory"]["digest"]
    assert pa_client().get(canvas).status_code == 409
    graph = client.get(canvas).json()
    assert graph["run"] == reply["requestId"] and graph["digest"] == reply["factory"]["digest"]
    assert graph["release"] == reply["factory"]["release"]
    assert [n["skill"] for n in graph["workflow"]["nodes"]] == reply["factory"]["skills"]
    assert graph["workflow"]["nodes"][3]["config"] == {"reverse": False}
    assert len(graph["workflow"]["edges"]) == 5 and "row" not in graph and "message" not in graph
    swapped = check | {"row": check["row"] | {"delta": 0}}
    assert client.post(path + "check", json=swapped).status_code == 422
    other = body | {"demonstration": [s if s != "forward" else "reverse" for s in task["steps"]]}
    reverse = client.post(path + "plan", json=other).json()
    assert reverse["factory"]["release"] != reply["factory"]["release"]
    assert reverse["row"]["delta"] == -reply["row"]["delta"]
    assert client.post(path + "check", json=check | {"run": reverse["requestId"]}).status_code == 422
    reverse_path = path + "canvas/" + reverse["requestId"]
    assert client.get(reverse_path).status_code == 409
    updated = check | {"steps": other["demonstration"], "row": reverse["row"], "run": reverse["requestId"]}
    assert client.post(path + "check", json=updated).status_code == 200
    assert client.get(reverse_path).json()["workflow"]["nodes"][3]["config"] == {"reverse": True}
    assert client.get(canvas).json() == graph
    for changed, stop in [({"duplicate": True}, "duplicate"),
                          ({"message": body["message"] | {"code": "PO-999"}}, "missing")]:
        denied = client.post(path + "plan", json=body | changed).json()
        assert denied["outcome"] == stop and denied["row"] is None and "save" not in denied["actions"]


def test_workspace_planner_binds_order_and_denies_wrong_actions(catalog, monkeypatch):
    from factory.domain.workspace import Plan
    from factory.entrypoints.recorder import workspace

    client = pa_client()
    task = work_sample(catalog)
    body = dict(revision=task["revision"], demonstration=task["steps"], message=task["message"], duplicate=False)
    proposal = dict(actions=["read", "database", "search", "lookup", "price", "sheets", *task["steps"][4:]],
                    order="PO-008", outcome="review", delta=-6000000)
    calls = []

    def planner(value, orders):
        calls.append(value)
        return Plan(**proposal), {"model": "test", "request_id": "demo",
                                  "factory": {"digest": "a" * 64}, "row": task["row"] if proposal["order"] else None}

    monkeypatch.setattr(workspace.planner, "plan", planner)
    path = BASE + "workspace/plan"
    sample = client.get(BASE + "workspace/orders").json()
    assert next(row["billed"] for row in sample["orders"] if row["code"] == "PO-008") == 240080000
    assert client.post(path, json=body | {"selector": "body"}).status_code == 422
    assert client.post(path, json=body | {"revision": "3" * 64}).status_code == 409
    assert not calls
    response = client.post(path, json=body)
    assert response.status_code == 200 and response.json()["requestId"] == "demo"
    for key, bad in [("outcome", "match"), ("delta", 0), ("order", "PO-001"), ("actions", ["read", "save"])]:
        previous = proposal[key]
        proposal[key] = bad
        assert client.post(path, json=body).status_code == 503
        proposal[key] = previous
    proposal.update(actions=["read"], order="", outcome="duplicate", delta=None)
    assert client.post(path, json=body | {"duplicate": True}).status_code == 200
    body["message"]["code"] = "PO-999"
    proposal.update(actions=["read", "database", "search", "lookup"], outcome="missing")
    assert client.post(path, json=body).status_code == 200


@pytest.mark.parametrize("signed_in", [False, True])
def test_reviewed_invoice_is_compiled_against_current_catalog(catalog, monkeypatch, signed_in):
    from collections import deque
    from factory.application.services.reviewed_invoice import INVOICE_BRIEF, INVOICE_DESCRIPTION
    from factory.entrypoints.recorder import assessments, projects

    monkeypatch.setattr(learning, "spent", deque())
    client = pa_client()
    body = {"brief": INVOICE_BRIEF, "description": INVOICE_DESCRIPTION, "language": "en", "input_reports": signed_in}
    url = BASE + "recommendation"
    monkeypatch.setattr(assessments, "audit", lambda *_: pytest.fail("Unexpected call to external audit"))
    monkeypatch.setattr("factory.adapters.models.examples.ExampleAuthor.__call__",
                        lambda *_: pytest.fail("Do not regenerate a reviewed invoice suite"))
    assert client.post(url, json=body).json() == {"supported": True}
    key = next(reversed(projects.recommendations))
    suite = projects.recommendations[key][1]["_examples"]
    assert suite["kind"] == "sheet" and suite["version"] == "reviewed-invoice@1"
    assert suite["suite"]["cases"][1]["exceptions"] == [0, 1]
    plan = projects.recommendations[key][1]["design"]
    assert plan["required"] == ["billed", "amount"]
    assert plan["steps"][0]["args"] == ["billed", "-", "$amount", "delta"]
    del catalog["tables"]["orders"]["fields"]["billed"]
    assert client.post(url, json=body).json() == {"supported": False, "ask": True, "reason": "unverified"}
    assert key not in projects.recommendations


def test_changed_invoice_requires_normal_assessment(monkeypatch):
    from types import SimpleNamespace
    from collections import deque
    from factory.application.services.reviewed_invoice import INVOICE_BRIEF, INVOICE_DESCRIPTION
    from factory.entrypoints.recorder import assessments

    monkeypatch.setattr(learning, "spent", deque())
    client = pa_client()
    body = {"brief": INVOICE_BRIEF, "description": INVOICE_DESCRIPTION, "language": "en"}
    monkeypatch.setattr(assessments, "audit", lambda *_: SimpleNamespace(intent="restricted", interaction="none"))
    for change in ({"brief": INVOICE_BRIEF + " Send it."}, {"description": ""}, {"language": "vi"},
                   {"device": {"protocol": 2}}):
        verdict = client.post(BASE + "recommendation", json=body | change).json()
        assert verdict == {"supported": False, "ask": False, "reason": "unsafe"}


def test_recommendation_tells_client_when_to_retry(monkeypatch):
    from collections import deque
    from factory.application.services import teaching

    monkeypatch.setattr(teaching, "monotonic", lambda: 3594.5)
    client = pa_client()
    monkeypatch.setattr(learning, "spent", deque([20.0] * 120))
    monkeypatch.setattr(learning, "inflight", {"a", "b", "c"})
    for delay in (26, 5):
        response = client.post(BASE + "recommendation", json={"brief": "Test", "language": "en"})
        assert response.status_code == 429
        assert response.headers["retry-after"] == str(delay)
        learning.spent.clear()
