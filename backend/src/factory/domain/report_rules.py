"""Bounded, data-only operations on the verified rows of an input report."""
from datetime import datetime, timedelta
from decimal import Decimal
from operator import eq, ge, gt, le, lt, ne
import re
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

COMPARE = {"eq": eq, "ne": ne, "gt": gt, "ge": ge, "lt": lt, "le": le}
SORT = {"asc", "desc"}
FieldName = Annotated[str, Field(max_length=80, pattern=r"^[^\x00-\x1f<>]*$")]


def _convert(value, kind):
    value = value.strip()
    if kind == "text":
        return value.casefold()
    if kind == "number":
        if not re.fullmatch(r"[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?", value):
            raise ValueError("Expected an unambiguous decimal")
        return Decimal(value.replace(",", ""))
    for fmt in ("%Y-%m-%d", "%d %b %Y", "%d %B %Y", "%b %d, %Y", "%B %d, %Y", "%Y年%m月%d日"):
        try:
            return datetime.strptime(value, fmt).date()
        except ValueError:
            pass
    raise ValueError("Expected an unambiguous date")


class ReportRule(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    op: Literal["asc", "desc", "eq", "ne", "lt", "le", "gt", "ge", "within", "limit"]
    field: FieldName
    kind: Literal["text", "number", "date"]
    value: FieldName
    days: int = Field(ge=0, le=36500)
    flag: FieldName

    @model_validator(mode="after")
    def valid(self):
        if self.op == "limit":
            if (self.field or self.flag or self.days or self.kind != "number"
                    or not self.value.isdigit() or not 1 <= int(self.value) <= 20):
                raise ValueError("Invalid row limit")
            return self
        if not self.field.strip() or (self.flag and not self.flag.strip()):
            raise ValueError("Name a column")
        if self.op in SORT:
            if self.days or self.value or self.flag:
                raise ValueError("Unexpected sort options")
        else:
            if not self.value.strip():
                raise ValueError("Missing comparison value")
            start = _convert(self.value, self.kind)
            if self.op == "within":
                if self.kind != "date":
                    raise ValueError("Expected a date window")
                try:
                    start + timedelta(days=self.days)
                except OverflowError:
                    raise ValueError("Date out of bounds") from None
            elif self.days:
                raise ValueError("Unexpected interval")
        return self

    def matches(self, cell):
        if not cell.strip():
            return None
        left, right = _convert(cell, self.kind), _convert(self.value, self.kind)
        if self.op == "within":
            return right <= left <= right + timedelta(days=self.days)
        return COMPARE[self.op](left, right)

    def accepts(self, cell: str) -> bool:
        if not cell.strip():
            return True
        try:
            _convert(cell, self.kind)
        except ValueError:
            return False
        return True


ReportRules = Annotated[list[ReportRule], Field(max_length=10)]


def validate_fields(columns: list[str], rules: ReportRules):
    """References are by column identity, not by position in a user's file."""
    names = {name.casefold() for name in columns}
    if len(names) != len(columns):
        raise ValueError("Ambiguous column names")
    for rule in rules:
        if rule.op != "limit" and rule.field not in columns:
            raise ValueError("Unknown source field")
        if rule.flag:
            if rule.flag.casefold() in names or len(names) >= 14:
                raise ValueError("Duplicate or excessive output columns")
            names.add(rule.flag.casefold())


def transform(columns, rows, rules: ReportRules):
    """Return column labels and (source index, cells) pairs. Preserve order among ties."""
    validate_fields(columns, rules)
    labels = list(columns)
    items = [(i, list(cells)) for i, cells in enumerate(rows)]
    if any(len(cells) != len(columns) for _, cells in items):
        raise ValueError("Invalid source width")
    for rule in rules:
        before = {i: tuple(cells) for i, cells in items}
        if rule.op == "limit":
            items = items[:int(rule.value)]
        else:
            index = columns.index(rule.field)
        if rule.op in SORT:
            present = [x for x in items if x[1][index].strip()]
            missing = [x for x in items if not x[1][index].strip()]
            present.sort(key=lambda x: _convert(x[1][index], rule.kind), reverse=rule.op == "desc")
            items = present + missing
        elif rule.flag:
            labels.append(rule.flag)
            for _, cells in items:
                match = rule.matches(cells[index])
                cells.append("" if match is None else "✓" if match else "")
        elif rule.op != "limit":
            items = [x for x in items if rule.matches(x[1][index])]
        ids = {i for i, _ in items}
        if (len(ids) != len(items) or not ids.issubset(before)
                or (rule.op in SORT or rule.flag) and len(ids) != len(before)
                or any(tuple(cells[:len(before[i])]) != before[i] or len(cells) != len(labels)
                       for i, cells in items)):
            raise ValueError("Broken row lineage")
    return labels, items
