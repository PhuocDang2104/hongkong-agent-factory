"""Studio requirements enter the shared Factory graph before any implementation is chosen."""
import re
from time import monotonic

from langgraph.graph import END

from factory.application.services.skill_registry import registry
from factory.application.services.teaching import Unavailable, training_message
from factory.application.services.verification_runner import pinned_suite, verify_candidate
from factory.application.telemetry import observe
from factory.domain.generated_skill import Candidate, SkillContract
from factory.domain.projects import TableDesign
from factory.domain.sheets import ensure
from factory.domain.training_graph import MEANINGS, record_key
from factory.domain.workflow import digest

from .recorder import Conflict
from .studio import StudioProject
from .table_projects import TableProject


def architecture(state):
    return state["artifacts"]["Atlas"]["value"]


class FactoryIntake(StudioProject):
    """Pin the decision of the Factory subgraph and stop at the sandbox proposal checkpoint."""

    plans_from_brief = True

    def __init__(self, session, brief, language, input_reports, catalog, reviewed, extensions):
        self.started, self.checkpoints, self.nodes = monotonic(), [], []
        self.session, self.brief, self.language = session, brief, language
        self.catalog, self.reviewed, self.extensions = catalog, reviewed, extensions
        self.input_reports, self.table, self.review = input_reports, None, None
        self.start({}, {"digest": digest([brief, language, input_reports])},
                   {"kind": "studio", "query": brief}, {"scope": "studio", "language": language}, [])
        self.advance("CONFIRM")
        if self.artifacts["Atlas"]["value"]["decision"] == "BLOCKED":
            self.phase = "BLOCKED"
        elif self.phase != "PROPOSE":
            raise Conflict

    def event(self, job, role, status, artifact):
        super().event(job, role, status, artifact)
        if status == "DONE":
            self.nodes.append(role)

    @staticmethod
    def capabilities(session, catalog, input_reports, extensions):
        skills = registry(catalog, input_reports)
        if extensions:
            skills["generated"] = extensions.available(session, catalog)
        # Only column-level completeness for the selected training edition. No row values
        # reach the architect or reviewer. A missing amount is distinct from numeric zero.
        complete = {
            key: [name for name in table["fields"] if table["rows"] and all(
                row.get(name) is not None and str(row[name]).strip() for row in table["rows"])]
            for key, table in catalog["tables"].items()
        }
        return {"skills": skills, "complete_fields": complete,
                "source_identity": {k: record_key(table) for k, table in catalog["tables"].items()},
                "meanings": {k: MEANINGS.get(k, k) for k in skills["sources"]},
                "joins": [{k: p[k] for k in ("from", "key", "to")} for p in catalog["paths"]]}

    def contract(self):
        return self.capabilities(self.session, self.catalog, self.input_reports, self.extensions)

    def acceptance(self):
        return super().acceptance() | {"table": ["sample", "changed", "partition", "locked_skills"]}

    def plan(self, state):
        # Pin exactly the reviewed architecture. No second LLM plan during assembly or approval.
        ensure(state["artifacts"]["Iris"]["value"]["objective"] == self.brief, "BRIEF_MISMATCH")
        if "design" not in self.reviewed:
            return {"decision": "STUDIO", "plan": self.reviewed}
        return self.check_table(self.reviewed, state["artifacts"]["Owen"]["value"], self.catalog)

    @staticmethod
    def check_table(plan, capabilities, catalog):
        design = TableDesign.model_validate(plan["design"])
        skills = capabilities["skills"]
        book = skills["business"].get(design.business)
        ensure(book and book["runtime"] == "sheet", "UNKNOWN_PLAYBOOK")
        ensure(design.source in skills["sources"] and (not book["sources"] or design.source in book["sources"]),
               "UNKNOWN_TABLE_SOURCE")
        fields = skills["sources"][design.source]
        ensure(set(design.required) <= set(fields), "UNKNOWN_REQUIRED_COLUMN")
        ensure(all(s.skill in skills["execution"]["sheet"] and s.skill not in {"read", "output", "partition", "derive"}
                   for s in design.steps), "INVALID_EXTENSION_STEPS")
        fields = [design.title, *(v for step in design.steps for v in step.args)]
        decision = "COMPOSE"
        if "contract" in plan:
            ensure("generated" in skills and "id" not in plan, "GENERATION_NOT_AVAILABLE")
            contract = SkillContract.model_validate(plan["contract"])
            contract.cases(skills["sources"][design.source])
            fields.extend([contract.name, contract.purpose])
            for case in contract.examples:
                fields.extend(s for s in [*case.inputs, case.expected] if not s.replace(".", "").isdecimal())
            decision = "EXTEND"
        elif "id" in plan:
            ensure(any(x["id"] == plan["id"] for x in capabilities["skills"].get("generated", [])),
                   "UNAPPROVED_SKILL")
            decision = "REUSE"
        for value in fields:
            ensure("[masked]" not in training_message(value, catalog)
                   and not re.search(r"https?://|\btoken\s*[:=]", value, re.I), "PRIVATE_BRIEF")
        return {"decision": decision, "plan": plan}

    @classmethod
    def preflight(cls, plan, request, context):
        """Use the same compilers and synthetic inputs without creating a job or approving code."""
        brief, language = request["brief"], request["language"]
        if "design" not in plan:
            spec, compiled = cls.compile_studio(brief, plan)
            ensure(cls.check_assembly(spec, compiled)["passed"], "SANDBOX_FAILED")
            return
        if "contract" in plan:
            # check_table has validated the test contract. Actual generation requires
            # a requested preview. No unsolicited recommendation can rely on this path.
            return
        catalog = context["catalog"]
        design = TableDesign.model_validate(plan["design"])
        if "id" in plan:
            design, catalog, _ = context["extensions"].bind_existing(context["session"], catalog, design, plan["id"])
        TableProject.prepare(catalog, design, brief, language).check()

    def connect(self, graph):
        # A failing candidate goes to the writer with the original tests. It cannot change the plan.
        for node in (self.write_skill, self.test_skill, self.compile_plan, self.preview_sandbox,
                     self.revalidate_plan):
            graph.add_node(node.__name__, node)
        graph.add_conditional_edges("architecture", lambda s: architecture(s)["decision"],
                                    {"BLOCKED": END, "EXTEND": "write_skill", "STUDIO": "compile_plan",
                                     "REUSE": "compile_plan", "COMPOSE": "compile_plan"})
        graph.add_edge("write_skill", "test_skill")
        graph.add_conditional_edges("test_skill", lambda s: "record" in s["candidate"],
                                    {True: "compile_plan", False: "write_skill"})
        graph.add_edge("compile_plan", "preview_sandbox")
        graph.add_edge("preview_sandbox", "PROPOSE")
        graph.add_edge("PROPOSE", "revalidate_plan")
        graph.add_edge("revalidate_plan", "engineering")

    def write_skill(self, state):
        self.nodes.append("write_skill")
        plan = architecture(state)["plan"]
        contract = SkillContract.model_validate(plan["contract"])
        attempt = state.get("candidate") or self.extensions.begin(
            self.catalog, TableDesign.model_validate(plan["design"]), contract)
        remaining = self.started + 245 - monotonic()
        ensure(remaining > 5, "SKILL_GENERATION_TIMEOUT")
        spec = contract.model_dump(exclude={"examples"}) | {"schema": attempt["inputs"]}
        error = attempt["failures"][-1] if attempt["failures"] else ""
        try:
            code = self.extensions.writer.write(spec, attempt["code"], error, min(42, remaining))
        except Exception as exc:
            raise Unavailable("SKILL_WRITER_UNAVAILABLE") from exc
        return {"candidate": attempt | {"code": code}}

    def test_skill(self, state):
        self.nodes.append("test_skill")
        attempt = state["candidate"]
        design = TableDesign.model_validate(attempt["design"])
        try:
            candidate = Candidate(source=design.source, contract=architecture(state)["plan"]["contract"],
                                  inputs=attempt["inputs"], code=attempt["code"])
            actual = self.extensions.exercise(candidate, self.catalog, design)
            if pin := self.reviewed.get("_verification"):
                contract, suite = pinned_suite(pin)
                record = {"id": attempt["id"], "hash": candidate.fingerprint, "candidate": candidate.model_dump()}
                bound = self.extensions.bind_candidate(self.catalog, design, record)
                with observe("factory.sandbox_verification", "evaluator") as event:
                    result = verify_candidate(contract, suite, design, bound)
                    event.update(criteria_required=len(result.checks),
                                 criteria_checked=len(result.checks) - len(result.missing),
                                 outcome="passed" if result.passed else "failed")
                    ensure(result.passed, "HELD_OUT_CHECKS_FAILED " + ", ".join(result.failed or result.missing))
                    self.verified_batches = len(suite.cases)
        except (ValueError, ArithmeticError, TypeError) as exc:
            if str(exc) == "SKILL_SANDBOX_UNAVAILABLE":
                raise
            error = str(exc)[:450] if isinstance(exc, ValueError) else type(exc).__name__
            failures = [*attempt["failures"], error]
            ensure(len(failures) < 3, "SKILL_TESTS_FAILED")
            return {"candidate": attempt | {"failures": failures}}
        record = {"id": attempt["id"], "hash": candidate.fingerprint, "candidate": candidate.model_dump()}
        return {"candidate": attempt | {"record": record, "actual": actual}}

    def compile_plan(self, state):
        self.nodes.append("compile_plan")
        decision = architecture(state)["decision"]
        plan = architecture(state)["plan"]
        if decision == "STUDIO":
            self.spec, assembly = self.compile_studio(self.brief, plan)
        else:
            design = TableDesign.model_validate(plan["design"])
            catalog = self.catalog
            if decision == "EXTEND":
                attempt = state["candidate"]
                design = TableDesign.model_validate(attempt["design"])
                catalog = self.extensions.bind_candidate(catalog, design, attempt["record"])
            elif decision == "REUSE":
                design, catalog, self.reused = self.extensions.bind_existing(self.session, catalog, design, plan["id"])
            self.table = TableProject.prepare(catalog, design, self.brief, self.language)
            self.spec, assembly = self.table.recipe, self.table.assembly
        self.compiled = self.pin(self.spec, assembly)
        return {"compiled": self.compiled}

    def preview_sandbox(self, state):
        self.nodes.append("preview_sandbox")
        if not self.table:
            ensure(self.test(state["compiled"])["passed"], "SANDBOX_FAILED")
            return {}
        self.review = self.table.preview()
        if architecture(state)["decision"] == "EXTEND":
            attempt = state["candidate"]
            record = attempt["record"]
            self.extensions.stage(self.session, self.table.approval.digest, record)
            self.review["generated"] = {"id": record["id"], "hash": record["hash"], "code": attempt["code"],
                                        "contract": record["candidate"]["contract"], "actual": attempt["actual"],
                                        "failures": attempt["failures"]}
        elif architecture(state)["decision"] == "REUSE":
            self.review["reused"] = self.reused
        return {}

    def revalidate_plan(self, state):
        self.nodes.append("revalidate_plan")
        if self.table:
            approval = self.table.approval
            catalog = self.catalog
            if self.extensions:
                catalog = self.extensions.bind_approved(self.session, catalog, approval.design)
            self.table = TableProject.prepare(catalog, approval.design, self.brief, self.language, approval.digest)
        self.verify_assembly(state["compiled"])
        return {}

    def verify_assembly(self, compiled):
        super().verify_assembly(compiled)
        if self.table:
            self.table.verify_assembly(compiled)

    def test(self, compiled):
        return self.table.test(compiled) if self.table else super().test(compiled)

    def receipt(self):
        return {"job": self.id, "phase": self.phase, "decision": self.artifacts["Atlas"]["value"]["decision"],
                "nodes": self.nodes.copy()}

    @staticmethod
    def verify_cached(approval, catalog, brief, language):
        TableProject.prepare(catalog, approval.design, brief, language, approval.digest)

    def finish(self, catalog):
        if self.phase != "PROPOSE":
            raise Conflict
        if self.table and self.extensions:
            # An early click must not consume the interrupt before the person approves the skill.
            self.extensions.bind_approved(self.session, catalog, self.table.approval.design)
        self.catalog = catalog
        draft = self.draft()
        result = {"factory": draft, "checkpoints": self.checkpoints, "trace": self.receipt()}
        if self.table:
            draft.update(table=self.table.approval.model_dump(), language=self.language)
            return result | {"spec": self.table.definition, "skills": [], "model": "sheet@1",
                             "reply": ("Đã kiểm thử trên hai bộ dữ liệu mẫu. Bấm Chạy để mở bảng kết quả."
                                       if self.table.vi else "Tested on two sample batches. Run to open the results.")}
        plan = self.artifacts["Atlas"]["value"]["plan"]
        return result | {"created_skills": plan["created"]} | {k: plan[k] for k in ("spec", "skills", "reply", "model")}
