"""Small, deterministic table algebra. A demonstrated action never becomes executable text."""
import operator
import re
from collections import defaultdict
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from .workflow import digest

Cell = str | int | float
Row = dict[str, Cell]
Kind = Literal["text", "number"]
MAX_VALUE = 9_000_000_000_000_000
COMPARISONS = {"=": operator.eq, "!=": operator.ne, ">": operator.gt, "<": operator.lt,
               ">=": operator.ge, "<=": operator.le}
ARITHMETIC = {"+": operator.add, "-": operator.sub, "*": operator.mul, "/": operator.truediv}
OPERATORS = {
    "filter": "[column, =|!=|>|>=|<|<=|contains, literal or $otherColumn]. For any of up to four "
              "conditions, separate triples with 'or' in the same list. Separate filter steps mean AND.",
    "join": "[key column, related table]. Lookup its unique code via a graph edge. Adds table.column fields.",
    "compute": "[left numeric column, operator, $otherColumn or number, new_name]. Per row use +|-|*|/ "
               "for arithmetic, or =|!=|>|>=|<|<= for a numeric flag (1 true, 0 false).",
    "group": "[key column, sum|count|avg|min|max, numeric column or * for count, new_name]. Only key and new_name remain.",
    "sort": "[column, asc|desc]. Stable sort.",
    "take": "[positive integer]. Keep the first N in current order.",
    "unique": "[column]. Keep the first occurrence of each value.",
    "select": "[column, ...]. Only the requested columns, in order.",
}


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)


class Operation(Strict):
    skill: str = Field(min_length=1, max_length=20)
    args: list[str] = Field(min_length=1, max_length=18)


class Program(Strict):
    source: str = Field(min_length=1, max_length=32)
    steps: list[Operation] = Field(max_length=10)


class Edit(Strict):
    code: str = Field(min_length=1, max_length=32)
    field: str = Field(min_length=1, max_length=32)
    value: int = Field(ge=0, le=999_999_999_999)


@dataclass(frozen=True)
class Sheet:
    fields: dict[str, Kind]
    rows: list[Row]

    def view(self) -> dict:
        return {"fields": self.fields, "rows": self.rows}

    def with_value(self, edit: Edit) -> "Sheet":
        ensure(self.fields.get(edit.field) == "number", "NUMERIC_COLUMN_REQUIRED")
        ensure(sum(r.get("code") == edit.code for r in self.rows) == 1, "UNKNOWN_RECORD")
        return Sheet(self.fields, [r | {edit.field: edit.value} if r["code"] == edit.code else r
                                   for r in self.rows])


def ensure(ok: object, message: str):
    if not ok:
        raise ValueError(message)


def number(value: str | float | int) -> int | float:
    if isinstance(value, str):
        ensure(re.fullmatch(r"-?\d{1,16}(\.\d{1,6})?", value), "NUMBER_REQUIRED")
    try:
        result = Decimal(str(value))
        ensure(result.is_finite() and abs(result) <= MAX_VALUE, "OUT_OF_RANGE")
        return int(result) if result == int(result) else float(round(result, 6))
    except InvalidOperation as exc:
        raise ValueError("OUT_OF_RANGE") from exc


def read(catalog: dict, source: str, batch: str = "sample") -> Sheet:
    ensure(source in catalog["tables"], "MISSING_SOURCE")
    table = catalog["tables"][source]
    fields = table["fields"]
    rows = table["rows"]
    if batch == "changed":
        # A second batch preserves all foreign keys, changes quantities and reverses input order.
        # Never mutate the projection, IDs, or policy text.
        rows = [{k: (max(0, v + ((i + j) % 5 - 2) * max(1, v // 10))
                     if fields[k] == "number" else v) for j, (k, v) in enumerate(row.items())}
                for i, row in enumerate(reversed(rows))]
    else:
        ensure(batch == "sample", "UNKNOWN_BATCH")
    return Sheet(fields.copy(), rows)


def operand(value: str, fields: dict, kind: str):
    if value.startswith("$"):
        name = value[1:]
        ensure(fields.get(name) == kind, "INCOMPATIBLE_OPERAND")
        return lambda row: row[name]
    constant = number(value) if kind == "number" else value
    return lambda row: constant


def _condition(fields, key, op, value):
    ensure(key in fields, "UNKNOWN_COLUMN")
    right = operand(value, fields, fields[key])
    if op == "contains":
        ensure(fields[key] == "text", "TEXT_REQUIRED")
        return lambda row: right(row).casefold() in row[key].casefold()
    ensure(op in COMPARISONS, "UNKNOWN_COMPARISON")
    return lambda row: COMPARISONS[op](row[key], right(row))


def column_name(name: str, fields: dict):
    ensure(re.fullmatch(r"[A-Za-z][A-Za-z0-9_]{0,31}", name) and name not in fields
           and name not in {"constructor", "prototype"}, "INVALID_ALIAS")


def lookup(catalog: dict, source: str, key: str, target: str) -> dict:
    table, field = key.split(".", 1) if "." in key else (source, key)
    matches = [path for path in catalog["paths"] if (
        path["from"], path["key"], path["to"]) == (table, field, target)]
    ensure(len(matches) == 1, "UNVERIFIED_JOIN")
    return matches[0]


def apply_step(catalog: dict, source: str, sheet: Sheet, step: Operation, batch: str = "sample") -> Sheet:
    fields, rows = sheet.fields, sheet.rows
    name, args = step.skill, step.args
    if name == "derive" and "derive" in catalog:
        pin = catalog["skills"]["derive"]
        ensure(len(args) == 2 and args[1] == pin["id"], "INVALID_SKILL_BINDING")
        return catalog["derive"](sheet)
    ensure(name in catalog["skills"] and name in OPERATORS, "SKILL_UNAVAILABLE")
    ensure(all(0 < len(v) <= 120 for v in args), "BAD_ARGUMENT")
    key = args[0]
    if name == "take":
        ensure(len(args) == 1 and key.isascii() and key.isdigit() and 1 <= int(key) <= 500, "INVALID_LIMIT")
        return Sheet(fields, rows[:int(key)])
    ensure(key in fields, "UNKNOWN_COLUMN")
    if name == "filter":
        ensure(len(args) % 4 == 3 and all(x.lower() == "or" for x in args[3::4]), "BAD_FILTER")
        # Validate every clause before looking at any row. Short-circuiting must never
        # hide an unknown field or incompatible comparison in a later clause.
        checks = [_condition(fields, *args[i:i+3]) for i in range(0, len(args), 4)]
        return Sheet(fields, [row for row in rows if any(check(row) for check in checks)])
    if name == "join":
        ensure(len(args) == 2, "BAD_JOIN")
        target = args[1]
        lookup(catalog, source, key, target)
        other = read(catalog, target, batch)
        right = {r["code"]: r for r in other.rows}
        extra = {f"{target}.{k}": v for k, v in other.fields.items()}
        ensure(not fields.keys() & extra.keys() and len(right) == len(other.rows), "AMBIGUOUS_JOIN")
        ensure(all(r[key] in right for r in rows), "MISSING_MATCH")
        return Sheet(fields | extra, [r | {f"{target}.{k}": v for k, v in right[r[key]].items()} for r in rows])
    if name == "compute":
        ensure(len(args) == 4 and fields[key] == "number", "NUMERIC_FORMULA_REQUIRED")
        _, op, value, alias = args
        column_name(alias, fields)
        if op in COMPARISONS:
            matches = _condition(fields, key, op, value)
            return Sheet(fields | {alias: "number"}, [r | {alias: int(matches(r))} for r in rows])
        ensure(op in ARITHMETIC, "UNKNOWN_OPERATOR")
        right = operand(value, fields, "number")
        ensure(op != "/" or all(right(r) != 0 for r in rows), "ZERO_DIVISOR")
        calculated = [r | {alias: number(ARITHMETIC[op](r[key], right(r)))} for r in rows]
        return Sheet(fields | {alias: "number"}, calculated)
    if name == "group":
        ensure(len(args) == 4, "BAD_GROUP")
        _, op, field, alias = args
        column_name(alias, {key: fields[key]})
        aggregates = {"sum": sum, "min": min, "max": max, "avg": lambda vs: sum(vs) / len(vs)}
        ensure((op == "count" and field == "*") or
               (op in aggregates and fields.get(field) == "number"), "BAD_AGGREGATE")
        buckets = defaultdict(list)
        for row in rows:
            buckets[row[key]].append(row)
        result = [{key: k, alias: len(rs) if op == "count" else number(aggregates[op]([r[field] for r in rs]))}
                  for k, rs in buckets.items()]
        return Sheet({key: fields[key], alias: "number"}, result)
    if name == "sort":
        ensure(len(args) == 2 and args[1] in ("asc", "desc"), "BAD_SORT")
        return Sheet(fields, sorted(rows, key=lambda r: r[key], reverse=args[1] == "desc"))
    if name == "unique":
        ensure(len(args) == 1, "BAD_KEY")
        first = {}
        for row in rows:
            first.setdefault(row[key], row)
        return Sheet(fields, list(first.values()))
    ensure(name == "select" and len(set(args)) == len(args) and all(k in fields for k in args),
           "BAD_SELECTION")
    return Sheet({k: fields[k] for k in args}, [{k: row[k] for k in args} for row in rows])


def execute(catalog: dict, program: Program, batch: str = "sample") -> Sheet:
    sheet = read(catalog, program.source, batch)
    for step in program.steps:
        sheet = apply_step(catalog, program.source, sheet, step, batch)
    return sheet


def compile_sheet(catalog: dict, program: Program) -> dict:
    ensure(program.steps, "NO_TRANSFORMATION")
    ensure("output" in catalog["skills"], "NO_OUTPUT_BINDING")
    table = program.source
    sheet = read(catalog, table)
    sources = [table]
    paths = []
    nodes = [{"skill": "read", "args": [table], "pin": catalog["skills"]["read"]}]
    for step in program.steps:
        sheet = apply_step(catalog, table, sheet, step)
        if step.skill == "join":
            paths.append(lookup(catalog, table, *step.args))
            sources.append(step.args[1])
        nodes.append(step.model_dump() | {"pin": catalog["skills"][step.skill]})
    nodes.append({"skill": "output", "args": ["sandbox"], "pin": catalog["skills"]["output"]})
    pins = {s: catalog["tables"][s]["binding"] for s in sources}
    compiled = {"program": program.model_dump(), "nodes": nodes, "bindings": pins, "paths": paths,
                "columns": sheet.fields, "target": "sandbox", "edition": catalog["edition"]}
    return compiled | {"digest": digest(compiled)}
