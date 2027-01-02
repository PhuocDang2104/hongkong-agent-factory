"""Closed vocabulary for live observation. No page labels, selectors or executable expressions."""
import re
from typing import Literal

from pydantic import Field, model_validator

from factory.domain.sheets import Strict
from factory.domain.training_graph import TABLES

NUMBER = re.compile(r"-?(?:0|[1-9][0-9]{0,7})(?:[.,][0-9]{1,6})?")
CELL = r"[A-P](?:100|[1-9][0-9]?)"
TERM = rf"(?:{CELL}|{NUMBER.pattern})"
FORMULA = re.compile(
    rf"=(?:{TERM}(?:[+*/-]{TERM}){{1,6}}|(?:SUM|AVERAGE|MIN|MAX|COUNT)\({CELL}:{CELL}\))"
)
CODE = re.compile(r"(?:PO|INC|HD)-[0-9]{1,5}")
COLUMNS = {column for names in TABLES.values() for column in names.split()}
STATES = {"outage", "degraded", "open", "closed", "pending", "active", "inactive", "done"}
CHOICES = {
    "table": ("table", set(TABLES)),
    "column": ("column", COLUMNS),
    "comparison": ("operator", {"=", "!=", ">", ">=", "<", "<=", "contains"}),
    "operator": ("operator", {"+", "-", "*", "/", "sum", "avg", "min", "max", "count"}),
    "order": ("order", {"asc", "desc"}),
    "team": ("option", {"ops", "data", "support"}),
    "status": ("option", STATES),
}


class DomDetail(Strict):
    field: Literal["threshold", "operand", "limit", "amount", "quantity", "reference", "cell", "formula",
                   "column", "table", "comparison", "operator", "order", "team", "status",
                   "urgent", "enabled", "selected"]
    value: str = Field(min_length=1, max_length=64)
    table: str | None = Field(default=None, max_length=16)
    column: str | None = Field(default=None, max_length=24)
    step: int | None = Field(default=None, ge=0, le=9)
    cell: str | None = Field(default=None, max_length=4)

    def valid_for(self, kind: str, control: str) -> bool:
        field, value = self.field, self.value
        if self.cell is not None and (field not in {"formula", "cell"} or not re.fullmatch(CELL, self.cell)):
            return False
        if any(v is not None for v in (self.table, self.column, self.step)):
            if field not in {"threshold", "operand", "selected", "comparison", "operator"}:
                return False
            if self.table not in TABLES or self.column not in TABLES[self.table].split() or self.step is None:
                return False
        if kind == "select" and field in CHOICES:
            target, options = CHOICES[field]
            return control == target and value in options
        if kind == "check" and control == "checkbox" and field in {"urgent", "enabled", "selected"}:
            return value in {"true", "false"} and (field != "selected" or self.column is not None)
        if kind != "fill":
            return False
        if field == "limit":
            return control in {"field", "value"} and bool(re.fullmatch("[1-9][0-9]{0,4}", value))
        if field in {"threshold", "operand"} and control in {"value", "field"}:
            return bool(NUMBER.fullmatch(value) or (value.startswith("$") and value[1:] in COLUMNS)
                        or (field == "threshold" and value in STATES))
        if control != "field":
            return False
        if field in {"amount", "quantity"}:
            return bool(NUMBER.fullmatch(value))
        if field == "reference":
            return bool(CODE.fullmatch(value))
        if field == "formula":
            return bool(FORMULA.fullmatch(value))
        if field == "cell":
            return bool(self.cell and (NUMBER.fullmatch(value) or CODE.fullmatch(value) or value in STATES))
        return False

    def in_catalog(self, catalog: dict) -> bool:
        tables = catalog["tables"]
        if self.table:
            fields = tables.get(self.table, {}).get("fields", {})
            return self.column in fields and (not self.value.startswith("$") or self.value[1:] in fields)
        if self.value.startswith("$"):
            return False
        if self.field == "table":
            return self.value in tables
        if self.field == "column":
            return any(self.value in table["fields"] for table in tables.values())
        return True


class DomAction(Strict):
    type: Literal["dom"]
    seq: int = Field(ge=1, le=80)
    ms: int = Field(ge=0, le=120500)
    kind: Literal["click", "fill", "check", "select"]
    control: Literal["button", "field", "checkbox", "option", "table", "column", "operator",
                     "value", "order", "apply", "undo", "filter", "compute", "group", "sort",
                     "take", "unique", "join", "select"]
    detail: DomDetail | None = None

    @model_validator(mode="after")
    def validate_detail(self):
        if self.detail and not self.detail.valid_for(self.kind, self.control):
            raise ValueError("INVALID_DOM_DETAIL")
        return self
