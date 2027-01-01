import json
from hashlib import sha256
from time import monotonic

import pytest

from factory.adapters import ocr_probe
from factory.adapters.studio_evaluator import evaluate_studio
from factory.application.services.business_checks import BusinessChecks, frozen_examples
from factory.application.services.input_report import report_plan
from factory.application.services.studio_dag import compile_plan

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


def run_probe(sources, loader, fault="", build=BUILD):
    calls = []

    def extract(view):
        calls.append(view["source"])
        payload, validate = report_plan(view, "offline")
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
        return validate({"status": "completed", "output": [{"content": [result]}]})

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


def test_document_verification_covers_reviewed_rows_without_uploading_files():
    (examples, failure), calls = run_probe(["documentInput"], lambda _: pytest.fail("Unexpected image probe"))
    assert not failure and len(calls) == 1
    assert examples["coverage"]["untested"] == ["candidate_document_layout", "remote_document_tools"]
