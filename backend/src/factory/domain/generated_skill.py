"""Requests and immutable tests for a single, read-only derived column."""
from typing import Annotated, Literal

from pydantic import Field

from .projects import Fingerprint
from .sheets import Sheet, Strict, column_name, ensure, number
from .workflow import digest

Name = Annotated[str, Field(pattern=r"^[a-zA-Z][A-Za-z0-9_]{0,31}$")]
Value = Annotated[str, Field(max_length=140)]
RUNTIME = "pure-row@1"


class Example(Strict):
    inputs: list[Value] = Field(min_length=1, max_length=10)
    expected: Value


class SkillContract(Strict):
    name: str = Field(min_length=1, max_length=56)
    purpose: str = Field(min_length=8, max_length=600)
    inputs: list[Name] = Field(min_length=1, max_length=10)
    output: Name
    kind: Literal["number", "text"]
    examples: list[Example] = Field(min_length=3, max_length=8)

    def cases(self, fields):
        column_name(self.output, fields)
        ensure(len(set(self.inputs)) == len(self.inputs) and set(self.inputs) <= fields.keys(),
               "INVALID_INPUT_FIELDS")
        rows, expected = [], []
        for ex in self.examples:
            ensure(len(ex.inputs) == len(self.inputs), "EXPECTED_ONE_VALUE_PER_INPUT")
            row = {k: number(v) if fields[k] == "number" else v for k, v in zip(self.inputs, ex.inputs)}
            ensure(row not in rows, "DUPLICATE_EXAMPLE")
            rows.append(row)
            expected.append(number(ex.expected) if self.kind == "number" else ex.expected)
        ensure(len(set(expected)) >= 2, "NEED_DISTINCT_EXPECTED_VALUES")
        return rows, expected


class SkillDecision(Strict):
    id: Fingerprint
    digest: Fingerprint
    decision: Literal["approve", "reject"]


class Candidate(Strict):
    source: Name
    contract: SkillContract
    code: str = Field(min_length=1, max_length=4000)
    inputs: dict[Name, Literal["text", "number"]]

    @property
    def fingerprint(self):
        return digest([RUNTIME, self.model_dump()])

    def validate_results(self, values, count):
        ensure(len(values) == count, "WRONG_ROW_COUNT")
        if self.contract.kind == "text":
            ensure(all(isinstance(v, str) and len(v) <= 512 for v in values), "EXPECTED_TEXT")
            return values
        ensure(all(type(v) in (int, float) for v in values), "EXPECTED_NUMBER")
        return [number(v) for v in values]

    def add_column(self, sheet: Sheet, values):
        key = self.contract.output
        column_name(key, sheet.fields)
        checked = self.validate_results(values, len(sheet.rows))
        return Sheet(sheet.fields | {key: self.contract.kind},
                     [r | {key: v} for r, v in zip(sheet.rows, checked, strict=True)])
