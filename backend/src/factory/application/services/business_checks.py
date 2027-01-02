"""Run the proposed implementation against independent, frozen input/output examples."""
from dataclasses import dataclass
from time import monotonic
from typing import Callable

from factory.application.telemetry import observe
from factory.domain.acceptance import LineSuite, SheetSuite
from factory.domain.links import hide
from factory.domain.manual_register import UnsupportedRows, matches_controls, prepare_register
from factory.domain.projects import TableDesign
from factory.domain.sheets import execute, number
from factory.domain.table_partition import split_source
from factory.domain.workflow import digest
from factory.domain.verification_contract import build_contract, freeze_suite
from factory.application.ports.planning_errors import Unavailable
from . import source_proof
from .verification_runner import pinned_suite, verify_candidate, verify_report
from .intake_decisions import comparable


def criteria_failure(vi):
    return ("Factory chưa xác minh được tiêu chí đánh giá nên chưa chạy thử hay tạo agent." if vi else
            "Factory could not verify the acceptance criteria. No tests ran and no agent was created.")


def register_controls(decisions):
    """Derive bounds from source-backed decisions, excluding unrelated trigger and delivery controls."""
    controls = []
    for claim in decisions.resolved if decisions else ():
        if claim.domain == "scalar" and claim.op == "set":
            continue
        op, value, _, _ = comparable(claim)
        # A threshold may belong to a downstream skill in the editable Tracker.
        # For a register, prove the numeric predicate independently from that skill.
        # A configured start age must be visible on the row. It grants no delivery action.
        start_age = (claim.subject == "duration" and claim.domain == "integer"
                     and claim.unit in {"calendar_day", "business_day"}
                     and claim.scope.anchor != "trigger" and claim.op == "set")
        if start_age:
            op = ">="
        if (claim.scope.condition != "*" or claim.unit == "row"
                or not start_age and claim.scope.anchor not in {"filter", "tableReport"}):
            op = "unsupported"
        controls.append(dict(op=op, value=str(value), field=claim.scope.field,
                             cap=claim.unit == "row" and claim.scope.field == "limit" and claim.scope.condition == "*",
                             flag=start_age and claim.scope.anchor not in {"filter", "tableReport"}))
    return controls


def unverified_parameters(plan, decisions, *, allow_summary_preview=False):
    """A line suite can prove summary delivery only. Recheck the real bound on a verified register."""
    if not plan or "issue" in plan or not decisions:
        return ()
    pin = plan.get("_verification") or {}
    if not pin and allow_summary_preview:
        # Older offline clients can inspect a summary proposal, never finalize it as a row rule.
        return ()
    requirements = pin.get("requirements") or {}
    examples = plan.get("_examples") or {}
    # With the independent verifier disabled, older prechecks still produce
    # register_rows examples. A pair of line summaries cannot prove row semantics.
    manual = any(step.get("skill") == "operation" for step in plan.get("steps", ()))
    if not (manual or requirements.get("source") == "register_rows" or examples.get("kind") == "register_rows"):
        return ()
    controls = register_controls(decisions)
    # A native limit on the tested path constrains the number of records, never a cell value.
    # Require a passing example which demonstrates the cap. A summary with no such step cannot qualify.
    limits = [step.get("parameter") for step in plan.get("steps", ()) if step["skill"] == "limit"]
    cases = (examples.get("suite") or {}).get("cases", ())
    if not pin and len(limits) == 1 and limits[0] and limits[0].isdigit():
        size = int(limits[0])
        if (cases and all(len(c["expected"]) <= size for c in cases)
                and any(len(c["inputs"]) > size == len(c["expected"]) for c in cases)):
            controls = [c for c in controls if not (c["cap"] and c["value"] == limits[0])]
    if (pin.get("register") and examples.get("kind") == "register_rows"
            and matches_controls(pin["register"]["rules"], controls, outputs=pin["register"]["outputs"])):
        return ()
    return tuple(sorted({c["field"] for c in controls}))


def unsupported_rows(vi):
    return ("Bản tổng hợp không đủ để kiểm tra quy tắc từng dòng. Bạn chỉ rõ cột số, phép so sánh và "
            "ngưỡng cần dùng trong sổ nhập tay, hoặc chọn nguồn bảng khác nhé?" if vi else
            "A summary cannot establish the requested row rule. Which numeric column, comparison and "
            "threshold should the manual register use, or would you prefer another table source?")


def frozen_examples(brief, interface, suite, *, version, decisions=None):
    """The same binding is checked for published samples and model-authored cases."""
    return {"fingerprint": digest([hide(brief), interface]), "kind": interface["kind"],
            "intent": digest(decisions) if decisions else None, "suite": suite, "version": version}


def boundary(plan, compiled, catalog):
    if "design" in plan:
        design = TableDesign.model_validate(plan["design"])
        if "contract" in plan or "id" in plan or any(s.skill in {"join", "derive"} for s in design.steps):
            # These use the native two-batch runner and (where applicable) the isolated code worker.
            return None
        source = catalog["tables"][design.source]
        projected, _ = split_source(catalog, design)
        fields = execute(projected, design).fields
        return dict(kind="sheet", source=design.source, inputs=list(source["fields"]),
                    types=list(source["fields"].values()), outputs=list(fields), output_types=list(fields.values()))
    graph = compiled["graph"]
    children = {e["target"] for e in graph["edges"]}
    sources = [n["data"]["skill"] for n in graph["nodes"] if n["id"] not in children]
    if sources == ["input"]:
        return {"kind": "lines"}
    if sources == ["operation"]:
        return {"kind": "register_rows"}
    if sources and set(sources) <= {"textInput", "imageInput", "documentInput"}:
        return {"kind": "report_rows"}
    return None


def decode(row, kinds):
    return [number(v) if k == "number" and v else v for k, v in zip(kinds, row, strict=True)]


def run_table(catalog, design, interface, case):
    source = catalog["tables"][design.source]
    rows = [dict(zip(interface["inputs"], decode(r, interface["types"]), strict=True)) for r in case.inputs]
    tables = {design.source: source | {"rows": rows}}
    isolated, exceptions = split_source({"tables": tables, "skills": catalog["skills"]}, design)
    sheet = execute(isolated, design)
    excluded = {id(x["row"]) for x in exceptions}
    return {"rows": [[row[key] for key in interface["outputs"]] for row in sheet.rows],
            "exceptions": [i for i, row in enumerate(rows) if id(row) in excluded]}


@dataclass
class BusinessChecks:
    author: Callable
    evaluate: Callable
    mode: str = "0"
    report: Callable | None = None
    ocr_probe: Callable | None = None
    report_profile: Callable | None = None

    def prepare(self, request, knowledge, capabilities, deadline, pinned):
        """Pin a semantic contract and hidden probes before proposing an implementation."""
        if self.mode not in ("1", "shadow") or request.get("effect"):
            return {}
        with observe("factory.criteria", "evaluator", prechecked=bool(pinned)) as event:
            try:
                criteria = self._prepare(request, knowledge, capabilities, deadline, pinned)
            except UnsupportedRows:
                event.update(outcome="blocked", reason_code="unsupported")
                return {} if self.mode == "shadow" else {"result": {"issue": "business_check",
                    "reasonCode": "unsupported", "stuck": "unverified",
                    "clarify": unsupported_rows(request.get("language") == "vi")}}
            except Unavailable:
                event.update(outcome="error", reason_code="transient_error")
                if self.mode == "shadow":
                    return {}
                raise
            except (ValueError, KeyError, ArithmeticError, TypeError):
                event.update(outcome="blocked", reason_code="unverified_criteria")
                return {} if self.mode == "shadow" else {"result": {"issue": "business_check",
                    "reasonCode": "unverified_criteria", "stuck": "unverified",
                    "clarify": criteria_failure(request.get("language") == "vi")}}
            event.update(outcome="checked", criteria_required=len(criteria["requirements"]["outputs"]) + 1)
            return {} if self.mode == "shadow" else {"verification": criteria}

    def _prepare(self, request, knowledge, capabilities, deadline, pinned):
        goal = hide(request["brief"])
        decisions = request.get("intent", {}).get("decisions", {})
        sources = capabilities["skills"]["sources"]
        scope = dict(goal=goal, decisions=decisions, sources=sources, meanings=capabilities["meanings"],
                     source_identity=capabilities.get("source_identity", {}),
                     edition=knowledge["edition"], evidence=knowledge["evidence"], joins=capabilities["joins"])
        # An exact, server-checked alternative initially has no assessment. Bind the first
        # confirmed assessment once, without replacing the original probes or capability proof.
        scope_token = digest([scope | {"decisions": {}}, capabilities, request.get("input_reports", False)])
        intent_token = digest(decisions) if decisions else None
        fingerprint = digest([scope_token, intent_token])
        prior = (pinned or {}).get("_verification")
        if prior:
            if prior.get("scope_token") != scope_token or prior.get("intent_token") not in (None, intent_token):
                raise ValueError("stale_contract")
            return prior | {"intent_token": intent_token}
        binding = dict(scope_token=scope_token, intent_token=intent_token)
        requirements = self.author.criteria(scope, deadline)
        source = requirements["source"]
        seed = int(fingerprint[:8], 16)
        controls = request.get("controls", ())
        row_rule = requirements.get("rules") or requirements.get("scope") == "where"
        if source == "register_rows" and (row_rule or controls or requirements.get("outputs")):
            boundary = capabilities["skills"].get("row_boundaries", {}).get(source, {})
            if ("register" not in capabilities["skills"].get("modes", [])
                    or boundary.get("verified") != "typed_rows"
                    or any(r["op"] not in boundary["operators"] for r in requirements["rules"])):
                raise UnsupportedRows
            return dict(**binding, fingerprint=fingerprint,
                        **prepare_register(requirements, scope | {"goal": fingerprint}, controls, seed))
        if source in ("lines", "report_rows") and row_rule:
            raise UnsupportedRows
        if source in sources:
            schema = dict(sources[source])
            for link in scope["joins"]:
                target = link["to"]
                if link["from"] == source and target in sources:
                    schema.update({target + "." + k: v for k, v in sources[target].items()})
            contract = build_contract(requirements, schema, scope | {"goal": fingerprint})
            frozen = freeze_suite(contract, seed)
            return dict(**binding, fingerprint=fingerprint, requirements=contract.requirements.model_dump(),
                        summary=contract.summary(), schema=contract.schema, seed=seed, suite_digest=frozen.digest)
        if source not in ("lines", "register_rows", "report_rows"):
            raise ValueError("unverified_source")
        interface = {"kind": source}
        previous = (pinned or {}).get("_examples")
        if previous:
            if previous["fingerprint"] != digest([goal, interface]):
                raise ValueError("stale_examples")
            suite = previous["suite"]
        else:
            with observe("factory.examples", "chain") as event:
                suite = self.author(dict(brief=goal, decisions=decisions, boundary=interface,
                                         criteria=requirements), deadline)
                event.update(outcome="checked")
        cases = LineSuite.model_validate(suite).cases
        if any(len(c.reviews) != requirements["approvals"] for c in cases):
            raise ValueError("unverified_approval_count")
        examples = frozen_examples(goal, interface, suite, version="lines@2", decisions=decisions)
        return dict(**binding, fingerprint=fingerprint, requirements=requirements, seed=seed, summary=requirements,
                    suite_digest=digest([fingerprint, seed, suite]), examples=examples)

    def verify(self, state, compiled, catalog, pinned, *, runtime=None):
        plan, request = state["candidate"], state["request"]
        pin = state.get("verification")
        if pin and "register" in pin:
            graph = compiled.get("graph") or {}
            if not any(node["data"].get("register") for node in graph.get("nodes", [])):
                return None, {"issue": "Use the confirmed manual register as the source.",
                              "example": {"checks": ["source"], "status": "unverified"}}
            with observe("factory.source_test", "evaluator", attempt=state["attempt"]) as event:
                cases = pin["cases"]
                observed = self.evaluate(graph, [c["inputs"] for c in cases], state["deadline"] - monotonic())
                passed = observed == [c["expected"] for c in cases]
                event.update(outcome="passed" if passed else "failed", criteria_required=len(cases),
                             criteria_checked=len(cases) if passed else 0)
                if not passed:
                    return None, {"issue": "The raw register rows failed independent checks.",
                                  "example": {"checks": ["register_rows"], "status": "failed"}}
                return dict(kind="register_rows", count=len(cases), suite_digest=pin["suite_digest"]), None
        if pin and "schema" in pin:
            with observe("factory.verification", "evaluator", attempt=state["attempt"]) as event:
                contract, suite = pinned_suite(pin)
                design = TableDesign.model_validate(plan["design"]) if "design" in plan else None
                if "contract" in plan and design and design.source == contract.requirements.source:
                    # This candidate has no code yet. Run the hidden suite inside the writer's
                    # sandbox before staging. It must never be promoted as an executed test.
                    event.update(outcome="waiting", reason_code="unverified", criteria_checked=0)
                    return {"kind": "sheet", "deferred": True, "suite_digest": suite.digest}, None
                if "id" in plan and runtime and runtime.get("extensions"):
                    design, catalog, _ = runtime["extensions"].bind_existing(
                        runtime["session"], catalog, design, plan["id"])
                result = verify_candidate(contract, suite, design, catalog)
                event.update(criteria_required=len(result.checks),
                             criteria_checked=len(result.checks) - len(result.missing),
                             outcome="passed" if result.passed else "failed",
                             reason_code="verified" if result.passed else "unverified")
                examples = dict(kind="sheet", coverage=result.summary(), suite_digest=suite.digest,
                                count=len(suite.cases))
                if not result.passed:
                    missing = list(result.failed or result.missing)
                    return examples, {"issue": "The output failed independent checks for " + ", ".join(missing)
                                      + ". Keep the required rows, field meanings, missing-value rules and signs.",
                                      "example": {"checks": missing, "status": "unverified" if result.unverified
                                                  else "failed"}}
                return examples, None
        interface = boundary(plan, compiled, catalog)
        prior = (pin or {}).get("examples") or state.get("examples") or (pinned or {}).get("_examples")
        if pin and (not interface or interface["kind"] != pin["requirements"]["source"]):
            return prior, {"issue": "Keep the agreed input source. Unable to verify this execution path.",
                           "example": {"checks": ["source"], "status": "unverified"}}
        scope = ""
        if pin and interface["kind"] == "report_rows":
            with observe("factory.source_test", "evaluator", attempt=state["attempt"]) as event:
                if self.mode == "1" and self.report_profile:
                    scope = source_proof.source_scope(state, compiled, catalog, runtime, self.report_profile())
                proof = None
                if (scope and pinned and runtime.get("checked_plan") is pinned
                        and not runtime.get("check_only") and state["attempt"] == 1):
                    checked_examples = pinned.get("_examples") or {}
                    proof = checked_examples.get("_source_proof")
                    scope = source_proof.bind_examples(scope, checked_examples)
                result = verify_report(self.report, self.evaluate, plan, compiled["graph"],
                                       request["language"], pin["requirements"],
                                       lambda: state["deadline"] - monotonic(), self.ocr_probe,
                                       scope=scope, extraction_proof=proof)
                coverage = result.summary()
                if "browser_png_ocr" in result.checks:
                    coverage["untested"] = ["candidate_layout_ocr", "jpeg", "image_classification"]
                if any(n["data"]["skill"] == "documentInput" for n in compiled["graph"]["nodes"]):
                    coverage.setdefault("untested", []).extend(["candidate_document_layout", "remote_document_tools"])
                if prior:
                    prior = prior | {"coverage": coverage}
                event.update(outcome="passed" if result.passed else "failed", cached=result.cached,
                             criteria_checked=len(result.checks) - len(result.missing),
                             criteria_required=len(result.checks),
                             reason_code="verified" if result.passed else "unverified")
                if not result.passed:
                    return prior, {"issue": result.diagnostic or
                                   "The source-to-report test could not establish full cell coverage.",
                                   "example": {"checks": list(result.failed or result.missing), "status": "unverified"}}
        if not interface:
            if prior:
                return prior, {"issue": "A revision cannot change the data source or bypass the original examples."}
            with observe("factory.business_test", "evaluator", payload={"scope": "native_checks_only"}) as event:
                event.update(outcome="skipped", payload={"coverage": "native_checks_only"})
            return None, None
        case_input = dict(brief=hide(request["brief"]), decisions=request.get("intent", {}).get("decisions", {}),
                          boundary=interface)
        # An offered alternative is checked before the person selects it. The identical
        # scoped brief then gains assessed decisions. Never drop an already-bound decision.
        fingerprint = digest([case_input["brief"], interface])
        intent = digest(case_input["decisions"]) if case_input["decisions"] else None
        if prior and (prior["fingerprint"] != fingerprint or prior["intent"] not in (None, intent)):
            return prior, {"issue": "The input or output contract changed. Keep the original contract."}
        table = interface["kind"] == "sheet"
        if not prior:
            with observe("factory.examples", "chain", payload=case_input) as record:
                suite = self.author(case_input, state["deadline"])
                prior = frozen_examples(request["brief"], interface, suite, version="generated@1",
                                        decisions=case_input["decisions"])
                record.update(payload=suite)
        elif intent and not prior["intent"]:
            prior = prior | {"intent": intent}
        tests = (SheetSuite if table else LineSuite).model_validate(prior["suite"]).cases
        with observe("factory.business_test", "evaluator", payload=prior,
                     attempt=state["attempt"], prechecked=bool(pinned)) as record:
            if table:
                design = TableDesign.model_validate(plan["design"])
                try:
                    observations = [run_table(catalog, design, interface, t) for t in tests]
                except (ValueError, ArithmeticError, KeyError, TypeError):
                    record.update(outcome="failed", payload={"failure": "synthetic_execution"})
                    return prior, {"issue": "Cannot run an example. Check field types, missing inputs and arithmetic."}
            else:
                observations = self.evaluate(compiled["graph"], [t.inputs for t in tests],
                                             state["deadline"] - monotonic())
            if len(observations) != len(tests):
                raise Unavailable("INCOMPLETE_ACCEPTANCE_RUN")
            failures = []
            for index, (test, actual) in enumerate(zip(tests, observations, strict=True)):
                if table:
                    expected = {"rows": [decode(row, interface["output_types"]) for row in test.expected],
                                "exceptions": test.exceptions}
                else:
                    expected = {"rows": test.expected, "reviews": test.reviews}
                if actual != expected:
                    failures.append({"batch": index + 1, "expected": expected, "actual": actual})
            record.update(outcome="failed" if failures else "passed",
                          payload={"count": len(tests), "observed": observations, "failures": failures})
            if failures:
                first = failures[0]
                keys = [k for k, v in first["expected"].items() if first["actual"].get(k) != v]
                issue = "Synthetic batch %d failed on %s. Correct the logic for all inputs." % (
                    first["batch"], ", ".join(keys))
                # Expose a single counterexample, retaining the other cases to catch overfitting.
                return prior, {"issue": issue, "example": first | {"inputs": tests[first["batch"]-1].inputs}}
        if scope and runtime.get("check_only") and not pinned:
            scope = source_proof.bind_examples(scope, prior)
            prior = prior | {"_source_proof": source_proof.issue(scope, result.evidence)}
        return prior, None
