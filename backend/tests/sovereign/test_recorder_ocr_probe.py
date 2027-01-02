import json
from collections import deque
from hashlib import sha256
from time import monotonic
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from factory.adapters import ocr_probe
from factory.adapters.studio_evaluator import evaluate_studio
from factory.adapters.trace_content import sanitized
from factory.application.ports.studio import Recipe
from factory.application.services import source_proof
from factory.application.services.business_checks import BusinessChecks, frozen_examples
from factory.application.services.input_report import report_plan
from factory.application.services.studio_dag import compile_plan
from factory.domain.automation import Device

BUILD = "ab" * 32


@pytest.fixture
def proof(tmp_path, monkeypatch):
    monkeypatch.setattr(ocr_probe, "_ROOT", tmp_path)

    def save(name, data):
        (tmp_path / name).write_bytes(data)
        return sha256(data).hexdigest()

    bundle = save("readSource.js", b"test")
    engine = save("engine.json", json.dumps(dict(reader=BUILD, bundle=bundle,
                  assets=dict.fromkeys(ocr_probe._ASSETS, BUILD))).encode())
    image = save("synthetic.png", b"\x89PNG\r\n\x1a\nfixture")
    text = "Color: Red Count: 31\nColor: Blue Count: 71"
    save("probe.json", json.dumps(dict(build=BUILD, text=text, expected=text, png=image, engine=engine)).encode())
    return tmp_path


@pytest.mark.parametrize("name", ["synthetic.png", "probe.json", "engine.json", "readSource.js"])
def test_ocr_adapter_requires_current_coherent_artifacts(proof, name):
    assert ocr_probe.load_ocr_probe(BUILD)
    assert not ocr_probe.load_ocr_probe("0"*64)
    path = proof / name
    path.write_bytes(path.read_bytes().replace(b"Red", b"Bed") if name == "probe.json" else b"invalid")
    assert not ocr_probe.load_ocr_probe(BUILD)
    path.unlink()
    assert not ocr_probe.load_ocr_probe(BUILD)


def model_response(payload, fault=""):
    context = json.loads(payload["input"])
    if "records" in context:
        rows = {k: v.split(",") for k, v in context["records"].items()}
        if fault == "typed":
            del rows["r2"]
    else:
        rows = [dict(cells=line.split()[1::2], evidence=line) for line in context["source"].splitlines()]
        if fault == "ocr":
            rows[1]["cells"][1] = ""
    result = {"type": "output_text", "text": json.dumps(dict(summary="QA", rows=rows))}
    return {"status": "completed", "output": [{"content": [result]}]}


def prepare_probe(sources, loader, fault="", build=BUILD):
    calls = []

    def extract(view):
        calls.append(view["source"])
        payload, validate = report_plan(view, "offline")
        return validate(model_response(payload, fault))

    def step(skill, parents):
        return dict(skill=skill, id=skill, parents=parents, parameter="", rules=[], label="")

    steps = [step(s, []) for s in sources] + [step("tableReport", sources), step("hitl", ["tableReport"]),
                                             step("output", ["hitl"])]
    graph = compile_plan(steps, dict(available_skills={s["skill"]: {} for s in steps}, library={}))
    fields = [dict(name="Batch", type="text"), dict(name="Units", type="number")]
    suite = dict(cases=[dict(inputs=[s], expected=[s], reviews=[[s]]) for s in ("one", "two")])
    pin = dict(requirements=dict(source="report_rows", outputs=["Batch", "Units"], approvals=int(fault != "gate")),
               examples=frozen_examples("QA", {"kind": "report_rows"}, suite, version="qa"))
    state = dict(candidate=dict(spec=dict(fields=fields)), request=dict(language="en", brief="QA",
                 ocr_probe={"build": build, "passed": True}), verification=pin, deadline=monotonic()+8, attempt=1)
    checks = BusinessChecks(None, evaluate_studio, report=extract, ocr_probe=lambda: loader(build))
    return checks, state, graph, calls


def run_probe(sources, loader, fault="", build=BUILD):
    checks, state, graph, calls = prepare_probe(sources, loader, fault, build)
    return checks.verify(state, graph, {}, None), calls


@pytest.mark.parametrize("sources", [["imageInput"], ["imageInput", "textInput"]])
def test_each_advertised_path_requires_its_own_evidence(proof, sources):
    (examples, failure), calls = run_probe(sources, ocr_probe.load_ocr_probe)
    assert not failure and len(calls) == 2 and ocr_probe.load_ocr_probe(BUILD).text in calls
    assert examples["coverage"]["passed"] and "candidate_layout_ocr" in examples["coverage"]["untested"]
    for fault in ("ocr", "typed", "gate"):
        (_, failure), _ = run_probe(sources, ocr_probe.load_ocr_probe, fault)
        assert failure["example"]["status"] == "unverified"
    (examples, failure), calls = run_probe(sources, lambda _: None)
    assert not calls and failure and not examples["coverage"]["passed"]


def test_invalid_review_graph_fails_before_requesting_paid_extraction(proof):
    (_, failure), calls = run_probe(["imageInput"], ocr_probe.load_ocr_probe, "gate")
    assert failure["example"]["status"] == "unverified"
    assert failure["example"]["checks"] == ["report_graph"]
    assert "approval" in failure["issue"] and "0" in failure["issue"] and "1" in failure["issue"]
    assert not calls


def test_text_only_does_not_require_ocr():
    (_, failure), calls = run_probe(["textInput"], lambda _: pytest.fail("Unexpected image probe"))
    assert not failure and len(calls) == 1


def test_preview_rechecks_ocr_graph_and_examples_without_repeating_paid_extraction(proof, monkeypatch, assessed):
    from factory import bootstrap
    from factory.adapters import studio_evaluator
    from factory.adapters.models import workflow_assistant
    from factory.adapters.models.examples import ExampleAuthor
    from factory.entrypoints import recorder
    from factory.sovereign.model_config import ROUTES

    models, batches, reads = [], [], []
    brief = "Read Batch and Units from a label image and review the table before display"

    def answer(payload, timeout):
        if "tools" not in payload:
            models.append(payload["model"])
            return model_response(payload)
        name = payload["tools"][0]["name"]
        if name == "build_project":
            chain = ("imageInput", "tableReport", "hitl", "output")
            args = dict(title="Labels", layout="Table", goal="Labels", reply="Review", lang="en",
                        fields=[dict(name="Batch", type="text"), dict(name="Units", type="number")],
                        steps=[dict(id=s, skill=s, label="", parents=[chain[i-1]] if i else [],
                                    parameter="", rules=[]) for i, s in enumerate(chain)])
        else:
            assert name == "review_project"
            args = dict(verdict="pass", issues=[], question="")
        return dict(status="completed", output=[dict(type="function_call", name=name, arguments=json.dumps(args))])

    def reply(data, invoke):
        return invoke("prepare_query", dict(stage="ready", brief="$request", reply="Ready", choices=[]))["reply"]

    def evaluate(graph, rows, remaining):
        batches.append(rows)
        return evaluate_studio(graph, rows, remaining)

    load = ocr_probe.load_ocr_probe

    def read(build):
        reads.append(build)
        return load(build)

    monkeypatch.setattr(recorder.learning, "spent", deque())
    monkeypatch.setattr(recorder.learning, "catalog", lambda: dict(tables={}, paths=[], skills={}))
    monkeypatch.setattr(recorder.assessments, "decision_checks_v2", "1")
    monkeypatch.setattr(recorder.conversation.model, "reply", reply)
    monkeypatch.setattr(workflow_assistant, "_response", answer)
    monkeypatch.setattr(ExampleAuthor, "criteria", lambda *_: dict(
        source="report_rows", outputs=["Batch", "Units"], approvals=1))
    monkeypatch.setattr(ExampleAuthor, "__call__", lambda *_: dict(
        cases=[dict(inputs=[s], expected=[s], reviews=[[s]]) for s in ("one", "two")]))
    monkeypatch.setattr(studio_evaluator, "evaluate_studio", evaluate)
    monkeypatch.setattr(ocr_probe, "load_ocr_probe", read)
    monkeypatch.setenv("ATOMS_FACTORY_CONTRACT_V2", "1")
    monkeypatch.setenv("ATOMS_LANGFUSE_ENVIRONMENT", "test-8104")
    monkeypatch.setenv("ATOMS_QA_RELEASE", BUILD)
    monkeypatch.setenv("ATOMS_OCR_BUILD", BUILD)
    service = bootstrap.pip_projects(recorder.learning, recorder.conversation, recorder.assessments,
                                     recorder.extensions, recorder.automation)
    monkeypatch.setattr(recorder, "projects", service)
    browser = TestClient(recorder.app, headers={"X-Recorder-Session": str(uuid4())})
    base = "/api/pa/learn/"
    response = browser.post(base + "chat", json=dict(
        message=brief, locale="en", thread=str(uuid4()), input_reports=True,
        view=dict(page="assistant", discovery=True), references=[dict(name="test.txt", text="Batch and Units")]))
    response.raise_for_status()
    handoff = response.json()
    assert "_source_proof" not in response.text
    body = dict(brief=handoff["discovery"]["brief"], language="en", input_reports=True,
                assessment=handoff["assessment"]["id"])
    assert models == [ROUTES["document"]] * 2 and reads == [BUILD] and len(batches) == 2
    url = base + "project/preview"
    assert browser.post(url, json=body | {"_source_proof": {}}).status_code == 422
    assert browser.post(url, json=body, headers={"X-Recorder-Session": str(uuid4())}).status_code == 409
    assert browser.post(url, json=body | {"brief": "Another brief"}).status_code == 409
    assert browser.post(url, json=body | {"device": {"protocol": 2}}).status_code == 409
    tickets = set()
    for _ in range(2):
        preview = browser.post(url, json=body)
        preview.raise_for_status()
        assert "_source_proof" not in preview.text
        result = preview.json()
        assert result["trace"]["phase"] == "PROPOSE" and result["planning"]["prechecked"]
        tickets.add(result["ticket"])
    assert len(tickets) == 2
    assert models == [ROUTES["document"]] * 2 and reads == [BUILD] * 3
    assert len(batches) == 6 and batches[:2] == batches[2:4] == batches[4:]
    monkeypatch.setitem(ROUTES, "document", "offline-changed")
    browser.post(url, json=body).raise_for_status()
    assert models[2:] == ["offline-changed"] * 2
    (proof / "readSource.js").write_bytes(b"stale")
    assert browser.post(url, json=body).status_code == 409
    assert len(models) == 4


@pytest.fixture
def prechecked(proof):
    checks, state, compiled, calls = prepare_probe(["imageInput"], ocr_probe.load_ocr_probe)
    checks.mode = "1"
    checks.report_profile = lambda: [BUILD, "offline"]
    state.update(knowledge={"edition": "QA"}, capabilities={"skills": {"generated": []}})
    state["request"].update(input_reports=True, intent={"decisions": {"field": "Batch"}}, recipes=[])
    runtime = dict(session=uuid4(), source_scope="server-review", device=Device(), check_only=True)
    saved, failure = checks.verify(state, compiled, {}, None, runtime=runtime)
    assert not failure and len(calls) == 2
    assert saved["_source_proof"].keys() == {"issued", "signature"}
    assert "_source_proof" not in sanitized(saved)
    runtime.update(check_only=False, checked_plan={"_examples": saved})
    return checks, state, compiled, calls, runtime


@pytest.mark.parametrize("change", [
    "session", "scope", "device", "permissions", "release", "model", "validator", "schema", "graph",
    "contract", "examples", "brief", "decisions", "recipes", "catalog", "registry", "ocr", "typed",
    "expired", "future", "forged", "coverage", "unscoped", "new_check",
])
def test_changed_or_untrusted_proofs_never_skip_extraction(prechecked, monkeypatch, change):
    from dataclasses import replace
    from factory.application.services import verification_runner

    checks, state, compiled, calls, runtime = prechecked
    pinned = runtime["checked_plan"]
    token = pinned["_examples"]["_source_proof"]
    catalog = {}
    if change == "session":
        runtime["session"] = uuid4()
    elif change == "scope":
        runtime["source_scope"] = "other-account-or-intake"
    elif change == "device":
        runtime["device"] = Device(protocol=2)
    elif change == "permissions":
        state["capabilities"]["skills"]["generated"] = [{"id": "new", "hash": "changed"}]
    elif change == "release":
        checks.report_profile = lambda: ["c" * 64, "offline"]
    elif change == "model":
        checks.report_profile = lambda: [BUILD, "other"]
    elif change == "validator":
        monkeypatch.setattr(source_proof, "VALIDATOR", "report-source@2")
    elif change == "schema":
        state["candidate"]["spec"]["fields"][1]["type"] = "text"
    elif change == "graph":
        compiled["graph"]["nodes"][0]["data"]["label"] = "Changed"
    elif change == "contract":
        state["verification"]["requirements"]["outputs"] = ["Batch"]
    elif change == "examples":
        state["verification"]["examples"]["version"] = "other"
    elif change == "brief":
        state["request"]["brief"] = "Changed"
    elif change == "decisions":
        state["request"]["intent"]["decisions"]["field"] = "Units"
    elif change == "recipes":
        state["request"]["recipes"] = [Recipe(name="New", steps=[{"op": "upper"}])]
    elif change == "catalog":
        catalog["revision"] = "new"
    elif change == "registry":
        state["knowledge"]["available_skills"] = {"new": "QA"}
    elif change == "ocr":
        original = checks.ocr_probe()
        checks.ocr_probe = lambda: replace(original, evidence="different-reader")
    elif change == "typed":
        original = verification_runner.report_probe
        monkeypatch.setattr(verification_runner, "report_probe",
                            lambda fields: ("changed", original(fields)[1]))
    elif change in {"expired", "future"}:
        delta = source_proof.TTL_NS if change == "expired" else -1
        monkeypatch.setattr(source_proof, "monotonic_ns", lambda: token["issued"] + delta)
    elif change == "forged":
        token["signature"] = "0" * 64
    elif change == "coverage":
        pinned["_examples"]["coverage"]["passed"] = False
    elif change == "unscoped":
        runtime["source_scope"] = ""
    elif change == "new_check":
        runtime["check_only"] = True
    else:
        pytest.fail(change)

    # A stale proof must not rescue a newly failing source test.
    checks.report = lambda view: calls.append(view["source"])
    _, failure = checks.verify(state, compiled, catalog, pinned, runtime=runtime)
    assert len(calls) == 3 and failure["example"]["status"] == "unverified"


def test_matching_proof_cannot_rescue_failed_approval_or_synthetic_cases(prechecked):
    checks, state, compiled, calls, runtime = prechecked
    pinned = runtime["checked_plan"]
    for faulty_run in (1, 2):
        runs = []

        def evaluate(graph, rows, remaining):
            observed = evaluate_studio(graph, rows, remaining)
            runs.append(rows)
            if len(runs) == faulty_run:
                observed[0]["reviews"] = []
            return observed

        checks.evaluate = evaluate
        _, failure = checks.verify(state, compiled, {}, pinned, runtime=runtime)
        assert failure and len(runs) == faulty_run and len(calls) == 2


def test_document_verification_covers_reviewed_rows_without_uploading_files():
    (examples, failure), calls = run_probe(["documentInput"], lambda _: pytest.fail("Unexpected image probe"))
    assert not failure and len(calls) == 1
    assert examples["coverage"]["untested"] == ["candidate_document_layout", "remote_document_tools"]


def test_public_rollout_requires_exact_ocr_evidence_and_enabled_checks(proof, monkeypatch):
    from factory import bootstrap
    from factory.adapters.models import model_api, scnet_documents
    from factory.settings import release_ocr_build

    monkeypatch.setenv("PA_PUBLIC", "1")
    monkeypatch.delenv("PA_LOOPBACK_PREVIEW", raising=False)
    monkeypatch.delenv("ATOMS_QA_RELEASE", raising=False)
    monkeypatch.setenv("ATOMS_LANGFUSE_ENVIRONMENT", "production")
    monkeypatch.setenv("ATOMS_PIP_ROUTE", "kimi-flash-low")
    monkeypatch.setenv("ATOMS_DECISION_CHECKS_V2", "1")
    monkeypatch.setenv("ATOMS_FACTORY_CONTRACT_V2", "1")
    monkeypatch.setattr(bootstrap, "configured", lambda _: "offline")
    monkeypatch.setattr(scnet_documents, "configured", lambda _: "offline")
    monkeypatch.delenv("ATOMS_WORKFLOW_RELEASE", raising=False)
    with pytest.raises(RuntimeError, match="configuration"):
        bootstrap.check_workflow_release()
    assert not scnet_documents.provider_enabled("SCNet")
    monkeypatch.setenv("ATOMS_WORKFLOW_RELEASE", "d"*40)
    build = release_ocr_build()
    assert build == sha256(("d"*40).encode()).hexdigest()
    monkeypatch.setenv("ATOMS_OCR_BUILD", build)
    with pytest.raises(RuntimeError, match="OCR proof"):
        bootstrap.check_workflow_release()
    path = proof / "probe.json"
    data = json.loads(path.read_bytes())
    lines = [f"Color: Red Count: {22+int(build[:2],16)%18}",
             f"Color: Blue Count: {62+int(build[2:4],16)%18}"]
    text = "\n".join(lines)
    path.write_text(json.dumps(data | dict(expected=text, text=text, build=build)))
    bootstrap.check_workflow_release()
    assert model_api.pip_model() == model_api.KIMI_FLASH
    assert model_api.ocr_model() == model_api.FAST_OCR
    assert scnet_documents.provider_enabled("SCNet")
    assert model_api.verification_model() == model_api.planning_model() == model_api.PLANNER
    for key, value in (("ATOMS_WORKFLOW_RELEASE", "e"*40), ("ATOMS_OCR_BUILD", BUILD),
                       ("ATOMS_QA_RELEASE", BUILD), ("ATOMS_PIP_ROUTE", "sol-low"),
                       ("ATOMS_FACTORY_CONTRACT_V2", "shadow"), ("ATOMS_DECISION_CHECKS_V2", "0")):
        with monkeypatch.context() as changed:
            changed.setenv(key, value)
            with pytest.raises(RuntimeError):
                bootstrap.check_workflow_release()
