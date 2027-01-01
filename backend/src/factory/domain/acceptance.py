"""Synthetic examples are data. They cannot contain scripts, predicates or executable steps."""
from typing import Annotated, Self

from pydantic import ConfigDict, Field, model_validator

from .sheets import Strict


LINE_CONVENTIONS = """For pasted lines the default input trims both ends of each line and omits
empty lines. A normalized comparison key ignores case, Vietnamese accents and outer whitespace,
not internal spacing. Comparison alone does not rewrite the retained text. Sorting uses English
alphabetical order. Preserve order unless the requirements ask for a change."""

Line = Annotated[str, Field(max_length=160, pattern=r"^[^\r\n]*$")]
Rows = Annotated[list[Line], Field(max_length=16)]
Row = Annotated[list[Line], Field(min_length=1, max_length=24)]


class LiteralValues(Strict):
    model_config = ConfigDict(str_strip_whitespace=False, allow_inf_nan=False)


class LineExample(LiteralValues):
    inputs: Rows = Field(min_length=1)
    expected: Rows
    reviews: list[Rows] = Field(max_length=8)


class SheetExample(LiteralValues):
    inputs: list[Row] = Field(min_length=1, max_length=12)
    expected: list[Row] = Field(max_length=12)
    exceptions: list[Annotated[int, Field(ge=0, le=11)]] = Field(max_length=12)

    @model_validator(mode="after")
    def valid_positions(self) -> Self:
        if self.exceptions != sorted(set(self.exceptions)) or any(i >= len(self.inputs) for i in self.exceptions):
            raise ValueError("Invalid exception positions")
        return self


def meaningful(examples):
    if len({repr(c.inputs) for c in examples}) != len(examples) or not any(c.expected for c in examples):
        raise ValueError("Use distinct inputs and include a positive result")


class LineSuite(Strict):
    cases: list[LineExample] = Field(min_length=2, max_length=4)

    @model_validator(mode="after")
    def check(self) -> Self:
        meaningful(self.cases)
        if any(not any(s.strip() for s in c.inputs) for c in self.cases):
            raise ValueError("Each batch requires data")
        return self


class SheetSuite(Strict):
    cases: list[SheetExample] = Field(min_length=2, max_length=4)

    @model_validator(mode="after")
    def check(self) -> Self:
        meaningful(self.cases)
        return self
