"""Source contract for a versioned manual-entry form, independent of Studio rendering."""
import json
import re
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import Field, model_validator

from .verification_contract import COMPARATORS, Name, Rule, Strict, build_contract, numeric, reference
from .workflow import digest


class UnsupportedRows(ValueError):
    """The known source cannot witness this row-level contract."""


def valid_entries(revision, rows):
    """Validate the stored row shape against this agent's completed revision in the same transaction."""
    spec = revision["spec"]
    fields = spec["fields"]
    graph = (revision.get("factory") or {}).get("graph", {})
    program = next((n["data"].get("register") for n in graph.get("nodes", [])
                    if n["data"]["skill"] == "operation"), None)
    if not program:
        width = len(fields) + int(spec["layout"] == "Calculator")
        return all(len(row) == width for row in rows)
    if (spec["layout"] != "Table" or len(rows) > 500 or
            program["fields"] != [{"name": f["name"], "type": f["type"]} for f in fields]):
        return False
    ids = set()
    for row in rows:
        if (len(row) != len(fields) + 1 or not any(cell.strip() for cell in row[:-1])
                or row[-1] in ids or not re.fullmatch(r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}", row[-1])):
            return False
        ids.add(row[-1])
        for column, cell in zip(fields, row[:-1], strict=True):
            value = cell.strip()
            if not value and column.get("required"):
                return False
            if value and column["type"] == "number":
                try:
                    if (not re.fullmatch(r"[+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?", value)
                            or Decimal(value) != Decimal(str(numeric(value)))):
                        return False
                except (ValueError, ArithmeticError, OverflowError):
                    return False
    return True


class RegisterField(Strict):
    name: Name
    type: Literal["text", "number"]


class Register(Strict):
    fields: list[RegisterField] = Field(min_length=1, max_length=14)
    rules: list[Rule] = Field(min_length=1, max_length=14)
    scope: Literal["all", "where"]
    predicate: str = Field(max_length=80)
    outputs: list[Name] = Field(min_length=1, max_length=14)

    @model_validator(mode="after")
    def validate_rules(self):
        fields = {f.name: f.type for f in self.fields}
        flags = {r.id for r in self.rules}
        names = [f.name for f in self.fields] + [r.id for r in self.rules]
        if (len(set(n.casefold() for n in names)) != len(names)
                or any(n.strip() != n or not n or n in {"_rowId", "__proto__", "constructor", "prototype"}
                       for n in names)):
            raise ValueError("invalid_register_names")
        if any(len(f.name) > 38 for f in self.fields):
            raise ValueError("invalid_register_form")
        if ((self.scope == "all" and self.predicate) or (self.scope == "where" and self.predicate not in flags)
                or len(set(self.outputs)) != len(self.outputs)
                or set(self.outputs) - set(names) or fields.keys() - set(self.outputs)
                or flags - set(self.outputs) - {self.predicate}):
            raise ValueError("invalid_register_projection")
        for rule in self.rules:
            if rule.op not in COMPARATORS or fields.get(rule.left) != "number":
                raise ValueError("invalid_register_comparison")
            value = numeric(rule.right)
            if Decimal(rule.right) != Decimal(str(value)):
                raise ValueError("inexact_register_operand")
        return self


def matches_controls(rules, controls, *, outputs=()):
    """Match only complete, unconditional numeric bounds. Never substitute a schedule or a row cap."""
    remaining = list(rules)
    for control in controls:
        match = next((r for r in remaining if r["op"] == control["op"]
                      and Decimal(r["right"]) == Decimal(control["value"])
                      and (not control.get("flag") or r["id"] in outputs)), None)
        if not match:
            return False
        remaining.remove(match)
    return not controls or not remaining


def prepare_register(requirements, policies, controls, seed):
    """Freeze a typed contract before seeing any proposed graph or example results."""
    try:
        rules = requirements["rules"]
        if (requirements["approvals"] or requirements["missing"] != "separate"
                or requirements["duplicates"] != "keep"
                or not matches_controls(rules, controls, outputs=requirements["outputs"])):
            raise UnsupportedRows
        flags = {r["id"] for r in rules}
        operands = {r["left"] for r in rules}
        fields = {name: "number" if name in operands else "text"
                  for name in requirements["outputs"] if name not in flags}
        program = Register(fields=[RegisterField(name=k, type=v) for k, v in fields.items()],
                           rules=rules, outputs=requirements["outputs"], scope=requirements["scope"],
                           predicate=requirements["predicate"])
        contract = build_contract(requirements, fields, policies)
        cases = register_cases(contract, program)
    except (KeyError, ValueError, ArithmeticError, TypeError) as exc:
        raise UnsupportedRows from exc
    return dict(register=program.model_dump(), summary=contract.summary() | {"register": program.model_dump()},
                requirements=requirements, seed=seed, cases=cases, suite_digest=digest([contract.digest, seed, cases]))


def register_cases(contract, program):
    """Keep identities fixed while swapping boundary values between rows of the same total."""
    samples = []
    for rule in program.rules:
        bound = numeric(rule.right)
        base = {f.name: 0 if f.type == "number" else "sample" for f in program.fields}
        rows = [base | {rule.left: value} for value in (bound - 1, bound, bound + 1, bound, "")]
        if contract.requirements.key and contract.schema[contract.requirements.key] == "text":
            for i, row in enumerate(rows):
                row[contract.requirements.key] = f"item-{i}"
            rows[3] = rows[1].copy()
        samples.extend(rows)
    identities = [str(UUID(int=i + 1)) for i in range(len(samples))]
    batches = []
    for batch in range(3):
        rows = [r.copy() for r in samples]
        if batch == 1:
            for i, rule in enumerate(program.rules):
                a, b = rows[5*i], rows[5*i+2]
                a[rule.left], b[rule.left] = b[rule.left], a[rule.left]
        entries = list(zip(identities, rows, strict=True))
        if batch == 2:
            entries.reverse()
        inputs, expected, exceptions = [], [], []
        for key, row in entries:
            inputs.append(json.dumps([*(str(row[f.name]) for f in program.fields), key]))
            proof = reference(contract, [row])
            if proof.exceptions:
                missing = [f.name for f in program.fields if f.name in contract.required and row[f.name] == ""]
                exceptions.append({"row": row | {"_rowId": key}, "missing": missing})
            expected.extend(item | {"_rowId": key} for item in proof.expected)
        batches.append({"inputs": inputs, "expected": {"columns": program.outputs, "rows": expected,
                                                       "exceptions": exceptions}})
    return batches


def register_form(plan, pin):
    """The verified missing-data policy owns the operand inputs, including HTML validation."""
    if not (pin and pin.get("register") and pin["requirements"]["missing"] == "separate"
            and isinstance(plan.get("spec"), dict) and isinstance(plan["spec"].get("fields"), list)):
        return plan
    operands = {rule["left"] for rule in pin["register"]["rules"]}
    fields = [column | {"required": False} if column["name"] in operands and column.get("required")
              else column for column in plan["spec"]["fields"]]
    return plan | {"spec": plan["spec"] | {"fields": fields}}


def bind_register(plan, compiled, pin):
    """Only the server may supply the reviewed rules. The architect supplies the matching form."""
    if not pin or "register" not in pin:
        return
    program = Register.model_validate(pin["register"])
    if register_form(plan, pin) != plan:
        raise ValueError("The reviewed form must allow separate reporting of missing operands.")
    fields = [{"name": f["name"], "type": f["type"]} for f in plan["spec"]["fields"]]
    nodes = compiled["graph"]["nodes"]
    if (plan["spec"]["layout"] != "Table" or fields != pin["register"]["fields"]
            or [n["data"]["skill"] for n in nodes] != ["operation", "output"] or nodes[0]["data"].get("text")):
        raise ValueError("Use exactly the confirmed register fields, types and order, Table, operation → output.")
    nodes[0]["data"]["register"] = program.model_dump()
