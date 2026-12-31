"""Compile the reviewed table plan into the same Factory used for Studio drafts.

The Canvas graph is a projection. The versioned program is executed by the
Recorder's graph runner, never the browser's keyword/text pipeline.
"""
from factory.application.ports.studio import Definition, Graph
from factory.application.services.skill_registry import registry
from factory.application.telemetry import observe, recording_io
from factory.domain.projects import TableApproval
from factory.domain.sheets import Program, compile_sheet, ensure
from factory.domain.table_partition import split_source, verify_partition
from factory.domain.workflow import digest

from .recorder import Conflict
from .studio import StudioProject
from .teaching import compile_query, executable, test_program

LABELS = {
    "compute": ("Tính toán", "Calculate"), "filter": ("Lọc dòng", "Filter rows"),
    "partition": ("Tách dòng thiếu", "Split missing"), "select": ("Chọn cột", "Select columns"),
    "take": ("Giới hạn", "Limit"), "sort": ("Sắp xếp", "Sort"), "group": ("Tổng hợp", "Group"),
    "unique": ("Loại trùng", "Deduplicate"), "join": ("Tra cứu", "Look up"),
}


def canvas(design, vi, generated=None):
    nodes, edges = [], []

    def add(key, skill, label, text):
        if nodes:
            prev = nodes[-1]["id"]
            edges.append({"id": prev + "-" + key, "source": prev, "target": key})
        nodes.append({"id": key, "type": "skill", "position": {"x": len(nodes) * 210, "y": 0},
                      "data": {"skill": skill, "label": label, "text": text}})

    add("step0", "operation", design.source, "ATOMS · " + design.source)
    if design.required:
        add("partition", "tableStep", LABELS["partition"][not vi], ", ".join(design.required))
    for i, step in enumerate(design.steps, 1):
        if step.skill == "derive" and generated:
            add(f"step{i}", "tableStep", generated["name"], "Python · " + step.args[0])
            continue
        args = " ".join(step.args)
        if step.skill == "compute":
            left, op, right, alias = step.args
            args = f"{alias} = {left} {op} {right.removeprefix('$')}"
        add(f"step{i}", "tableStep", LABELS[step.skill][not vi], args)
    add("output", "output", design.title, "Table")
    return Graph.model_validate({"nodes": nodes, "edges": edges}).model_dump(exclude_none=True)


class TableProject(StudioProject):
    @classmethod
    def prepare(cls, catalog, design, brief, language, expected=None):
        return cls(catalog, design, brief, language, expected)

    def __init__(self, catalog, design, brief, language, expected):
        book = registry(catalog)["business"].get(design.business)
        ensure(book and book["runtime"] == "sheet", "UNKNOWN_PLAYBOOK")
        ensure(not book["sources"] or design.source in book["sources"], "INCOMPATIBLE_BUSINESS_SOURCE")
        self.source = catalog["tables"].get(design.source, {}).get("rows", [])
        if design.required and recording_io("factory.run"):
            with observe("table.partition", "tool", input_count=len(self.source),
                         payload={"required": design.required, "rows": self.source}) as record:
                self.catalog, self.exceptions = split_source(catalog, design)
                complete = self.catalog["tables"][design.source]["rows"]
                record.update(output_count=len(complete), exception_count=len(self.exceptions),
                              payload={"rows": complete, "exceptions": self.exceptions})
        else:
            self.catalog, self.exceptions = split_source(catalog, design)
        program = Program(source=design.source, steps=design.steps)
        self.sheet = compile_sheet(self.catalog, program)
        self.runner = compile_query(self.sheet, self.catalog, workspace=False)
        self.language, self.brief = language, brief
        self.vi = language == "vi"
        identity = digest([brief, book, design.model_dump(), self.sheet["digest"],
                           "sheet.partition@1", catalog["tables"][design.source]["binding"]])
        if expected and identity != expected:
            raise Conflict
        self.approval = TableApproval(design=design, digest=identity)
        fields = [{"name": name, "type": "number" if kind == "number" else "text"}
                  for name, kind in self.sheet["columns"].items()]
        ensure(1 <= len(fields) <= 14, "SELECT_UP_TO_14_COLUMNS")
        self.definition = Definition(title=design.title, fields=fields, layout="Table", formula="Sum",
                                     accent="blue", search=False, csv=False, summary=False).model_dump()
        self.recipe = self.definition | {"digest": identity}
        locks = [*self.runner["skill_lock"]]
        if design.required:
            locks.insert(1, {"id": "sheet.partition@1", "required": design.required})
        self.assembly = {"kind": "studio", "query": brief, "workflow": canvas(design, self.vi, catalog["skills"].get("derive")),
                         "skill_lock": locks, "policy_version": "studio-sandbox@1",
                         "decision_model": "sheet@1", "without_llm": True, "required_permissions": []}

    def check(self):
        with observe("factory.validate_table", "evaluator", input_count=len(self.source)) as record:
            tested = self._validate()
            record.update(passed=tested["passed"], output_count=len(tested["rows"]),
                          exception_count=len(self.exceptions))
            return tested

    def _validate(self):
        design = self.approval.design
        checks = test_program(self.sheet, self.catalog, self.runner)
        ensure(checks["passed"] and verify_partition(self.source, design.required), "SANDBOX_FAILED")
        return checks

    def preview(self):
        tested = self.check()
        return {"approval": self.approval.model_dump(), "total": len(self.source), "count": len(tested["rows"]),
                "exceptions": len(self.exceptions), "columns": list(self.sheet["columns"]),
                "example": tested["rows"][:2]}

    def test(self, compiled):
        self.verify_assembly(compiled)
        plan = self.approval.design
        steps = compiled["workflow"]["nodes"]
        checks = self.check()["checks"] | {
            "partition": True,
            "typed_fields": list(self.sheet["columns"]) == [f["name"] for f in self.definition["fields"]],
            "connected_output": steps[-1]["id"] == "output" and len(steps) == len(plan.steps) + 2 + bool(plan.required),
            "locked_skills": len(steps) == len(compiled["skill_lock"]),
        }
        return {"passed": all(checks.values()), "checks": checks}

    def verify_assembly(self, compiled):
        if compiled != self.pin(self.recipe, self.assembly):
            raise Conflict

    def run(self, fingerprint, batch):
        if self.pin(self.recipe, self.assembly)["digest"] != fingerprint:
            raise Conflict
        result = executable(self.runner, self.catalog).invoke({"source": {"batch": batch}})
        values = {k: v["rows"] for k, v in result["values"].items()}
        if self.approval.design.required:
            values["partition"] = values["step0"]
            if batch == "sample":
                values["step0"] = self.source
        return {"columns": list(self.sheet["columns"]), "rows": result["result"]["rows"],
                "exceptions": self.exceptions, "values": values, "digest": fingerprint}
