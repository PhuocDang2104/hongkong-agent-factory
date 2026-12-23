"""A browser recipe only binds data to observed operations. No selectors, code, URLs or click targets."""
from typing import Literal

from pydantic import Field, model_validator

from .sheets import Strict, ensure

Feed = Literal["fixed", "rest", "sheets", "excel", "factory"]


class Binding(Strict):
    kind: Literal["fill", "select", "check", "click"]
    column: str | None = Field(default=None, min_length=1, max_length=64)

    @model_validator(mode="after")
    def writable(self):
        ensure(self.kind in ("fill", "select") or self.column is None, "FIXED_CONTROL")
        return self


class Recipe(Strict):
    recording: str = Field(pattern=r"^[0-9a-f-]{36}$")
    source: Feed
    schema_id: str = Field(pattern=r"^[a-f0-9]{64}$")
    steps: list[Binding] = Field(min_length=1, max_length=40)

    @model_validator(mode="after")
    def validate_source(self):
        ensure((self.source != "fixed") == any(s.column for s in self.steps), "CHECK_BINDINGS")
        return self


class Prepare(Strict):
    recipe: Recipe
    snapshot: str = Field(pattern=r"^[a-f0-9]{64}$")
    row: int = Field(ge=0, le=49)


def parameter(step: Binding, row: dict) -> str | None:
    if step.column is None:
        return None
    ensure(step.column in row, "MISSING_COLUMN")
    value = str(row[step.column])
    ensure(0 < len(value) <= 160 and value.isprintable(), "INVALID_VALUE")
    return value
