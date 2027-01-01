"""Source-bound business assertions. No candidate graph, code or runtime row enters the oracle."""
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
from random import Random
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

from .workflow import digest

Name = Annotated[str, Field(min_length=1, max_length=80)]
COMPARATORS = {"=", "!=", "<", ">", "<=", ">="}
VERSION = "business@2"


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, frozen=True)


class Rule(Strict):
    id: Name
    left: Name
    op: Literal["+", "-", "*", "/", "=", "!=", "<", ">", "<=", ">=", "and", "or"]
    right: Name


class Expectations(Strict):
    source: Name
    key: str = Field(max_length=80)
    scope: Literal["all", "where"]
    predicate: str = Field(max_length=80)
    missing: Literal["separate", "reject"]
    duplicates: Literal["keep", "first"]
    evidence: list[Name] = Field(min_length=1, max_length=16)
    unit: str = Field(max_length=60)
    approvals: int = Field(ge=0, le=8)
    forbidden: list[Name] = Field(max_length=16)
    rules: list[Rule] = Field(max_length=20)
    outputs: list[Name] = Field(max_length=48)


@dataclass(frozen=True)
class VerificationContract:
    requirements: Expectations
    schema: dict
    required: tuple
    digest: str
    links: tuple = ()
    version: str = VERSION

    def summary(self):
        return {"version": self.version, "digest": self.digest, **self.requirements.model_dump(),
                "required": list(self.required), "links": [list(link) for link in self.links]}


@dataclass(frozen=True)
class ReferenceCase:
    inputs: list
    expected: list
    exceptions: list


@dataclass(frozen=True)
class FrozenSuite:
    cases: tuple
    seed: int
    digest: str


def numeric(token):
    try:
        value = Decimal(str(token))
        if value.is_finite() and abs(value) <= 9_000_000_000_000_000 and value.as_tuple().exponent >= -12:
            return int(value) if int(value) == value else float(value)
    except (InvalidOperation, OverflowError, ValueError):
        pass
    raise ValueError("unverified_constant")


def _bind_fields(spec, fields):
    names = set(fields) | {r.id for r in spec.rules}

    def resolve(key):
        if key in names or not key:
            return key
        stripped = key.removeprefix(spec.source + ".")
        if stripped in fields:
            return stripped
        matches = [name for name in fields if name.endswith("." + key)]
        if len(matches) != 1:
            raise ValueError("unverified_column_binding")
        return matches[0]

    rules = []
    for rule in spec.rules:
        right = rule.right
        if right.startswith("$"):
            right = "$" + resolve(right[1:])
        rules.append(rule.model_copy(update={"left": resolve(rule.left), "right": right}))
    return spec.model_copy(update={"rules": rules, "outputs": [resolve(x) for x in spec.outputs],
                                   "key": resolve(spec.key)})


def build_contract(decisions, source_schema, policies):
    spec = _bind_fields(Expectations.model_validate(decisions), source_schema)
    evidence = policies.get("evidence", {})
    if not set(spec.evidence) <= {"goal", *evidence} or not policies.get("edition"):
        raise ValueError("unverified_source")
    schema = dict(sorted(source_schema.items()))
    if not schema or set(schema.values()) - {"text", "number"}:
        raise ValueError("unverified_schema")
    if spec.key and spec.key not in schema or not spec.key and spec.duplicates == "first":
        raise ValueError("unverified_identity")
    if not spec.outputs or len(set(spec.outputs)) != len(spec.outputs):
        raise ValueError("unverified_outputs")
    fields, flags, required = schema.copy(), set(), set()
    used_by_output = set(spec.outputs)
    # A hidden filter flag still depends on complete numeric operands. Text
    # filters may deliberately compare a blank category. Join keys stay scoped
    # to the source, not to a derived column of the related table.
    used_by_filter = {spec.predicate} if spec.scope == "where" else set()
    for r in reversed(spec.rules):
        operands = {r.left}
        if r.right.startswith("$"):
            operands.add(r.right[1:])
        for needed in (used_by_output, used_by_filter):
            if r.id in needed:
                needed.update(operands)
    required.update(k for k in used_by_filter if schema.get(k) == "number" and "." not in k)
    for r in spec.rules:
        if r.id in fields or r.left not in fields:
            raise ValueError("unverified_rule")
        ref = r.right[1:] if r.right.startswith("$") else None
        if ref is not None and fields.get(ref) != fields[r.left]:
            raise ValueError("unverified_operand")
        if r.op in ("and", "or"):
            if r.left not in flags or ref not in flags:
                raise ValueError("unverified_flag")
        elif fields[r.left] == "number":
            if ref is None:
                numeric(r.right)
        elif r.op not in COMPARATORS:
            raise ValueError("unverified_text")
        if r.op in COMPARATORS or r.op in ("and", "or"):
            flags.add(r.id)
        if r.id in used_by_output or r.op in ("+", "-", "*", "/"):
            required.update(k for k in (r.left, ref) if k in schema and "." not in k)
        fields[r.id] = "number"
    if set(spec.outputs) - fields.keys() or (spec.scope == "all" and spec.predicate) or (
            spec.scope == "where" and spec.predicate not in flags):
        raise ValueError("unverified_scope")
    proof = dict(version=VERSION, requirements=spec.model_dump(), schema=schema,
                 edition=policies["edition"], goal=policies.get("goal"),
                 citations={k: evidence.get(k) for k in spec.evidence})
    links = tuple(sorted((edge["key"], edge["to"]) for edge in policies.get("joins", [])
                         if edge["from"] == spec.source and edge["key"] in schema))
    return VerificationContract(spec, schema, tuple(sorted(required)), digest([proof, links]), links)


def _evaluate(op, a, b):
    # Reference interpretation is independent from sheets.apply_step and the sandbox.
    if op in COMPARATORS:
        return int({"=": a == b, "!=": a != b, "<": a < b, ">": a > b, "<=": a <= b, ">=": a >= b}[op])
    if op == "and":
        return int(bool(a and b))
    if op == "or":
        return int(bool(a or b))
    left, right = Decimal(str(a)), Decimal(str(b))
    if op == "/":
        if not right:
            raise ValueError("unverified_divisor")
        return numeric(round(left / right, 10))
    return numeric({"+": left + right, "-": left - right, "*": left * right}[op])


def reference(contract, rows):
    expected, exceptions, seen = [], [], set()
    req = contract.requirements
    for index, source in enumerate(rows):
        row = dict(source)
        if any(row.get(k) in (None, "") for k in contract.required):
            if req.missing != "separate":
                raise ValueError("unexpected_missing")
            exceptions.append(index)
            continue
        if req.duplicates == "first":
            if row[req.key] in seen:
                continue
            seen.add(row[req.key])
        for rule in req.rules:
            right = rule.right
            if right.startswith("$"):
                right = row[right[1:]]
            elif contract.schema.get(rule.left) != "text":
                right = numeric(right)
            row[rule.id] = _evaluate(rule.op, row[rule.left], right)
        if req.scope == "all" or row[req.predicate]:
            expected.append({k: row[k] for k in req.outputs})
    return ReferenceCase(rows, expected, exceptions)


def _derived_probes(contract, baseline):
    """For each arithmetic threshold solve for a single input, then verify the actual boundary.

    Reject comparisons we cannot exercise. A constant column of false flags provides no proof.
    """
    expressions = {}
    for rule in contract.requirements.rules:
        if rule.op in ("+", "-", "*", "/"):
            expressions[rule.id] = rule

    def compute(name, row):
        if name in row:
            return row[name]
        item = expressions[name]
        right = compute(item.right[1:], row) if item.right.startswith("$") else numeric(item.right)
        return _evaluate(item.op, compute(item.left, row), right)

    def distance(item, row):
        right = compute(item.right[1:], row) if item.right.startswith("$") else numeric(item.right)
        return compute(item.left, row) - right

    for rule in contract.requirements.rules:
        if rule.op not in COMPARATORS or (rule.left not in expressions and rule.right[1:] not in expressions):
            continue
        for target in (-1, 0, 1):
            for key, kind in contract.schema.items():
                if kind != "number":
                    continue
                try:
                    current = distance(rule, baseline)
                    slope = distance(rule, baseline | {key: baseline[key] + 1}) - current
                    if not slope:
                        continue
                    value = numeric(round(baseline[key] + (target - current) / slope, 10))
                    probe = baseline | {key: value}
                    if abs(distance(rule, probe) - target) < 1e-7:
                        yield probe
                        break
                except (ArithmeticError, KeyError, ValueError):
                    continue
            else:
                raise ValueError("unverified_derived_boundary")


def freeze_suite(contract, seed):
    """Generate matched, asymmetric, threshold, repeated-key and absent-operand probes."""
    rng = Random(seed)
    req, fields = contract.requirements, contract.schema
    def sample():
        return {k: rng.randint(5, 59) if t == "number" else f"v{rng.randrange(100, 999)}"
                for k, t in fields.items()}
    match = sample()
    for rule in req.rules:
        if rule.left in fields and rule.right.startswith("$") and rule.right[1:] in fields:
            match[rule.left] = match[rule.right[1:]]
        elif rule.left in fields and rule.op in COMPARATORS and not rule.right.startswith("$"):
            match[rule.left] = numeric(rule.right) if fields[rule.left] == "number" else rule.right
    probes = [match, *_derived_probes(contract, match)]
    for k in sorted(set(contract.required) | {r.left for r in req.rules if r.left in fields}):
        variations = ([match[k] - 1, match[k] + 1] if fields[k] == "number" else ["other"])
        for value in variations:
            probes.append(match | {k: value})
    if req.key:
        probes.append(match.copy())
    cases = []
    for i in range(2):
        rows = [sample(), *(dict(p) for p in probes), sample()]
        if i:
            rng.shuffle(rows)
            if req.missing == "separate":
                rows.extend(sample() | {k: ""} for k in contract.required)
        for key, target in contract.links:
            # Give distinct related records distinct synthetic keys. No catalog row is copied.
            seen = {}
            for row in rows:
                values = tuple(v for k, v in row.items() if k.startswith(target + "."))
                if row[key] in ("", None):
                    continue
                if seen.setdefault(row[key], values) != values:
                    row[key] = f"rel{len(seen)}"
                    seen[row[key]] = values
                row[target + ".code"] = row[key]
        cases.append(reference(contract, rows))
    if not any(c.expected for c in cases):
        raise ValueError("unverified_positive_example")
    if req.scope == "where" and not any(len(c.inputs) > len(c.exceptions) + len(c.expected) for c in cases):
        raise ValueError("unverified_negative_example")
    return FrozenSuite(tuple(cases), seed, digest([contract.digest, seed, [vars(c) for c in cases]]))
