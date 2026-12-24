"""Contracts for reviewed, reusable training workflows. Only typed operations reach Factory."""
from typing import Annotated, Literal

from pydantic import Field, model_validator

from .sheets import Edit, Program, Strict, ensure
from .workspace import Message, Step, validate_steps

Fingerprint = Annotated[str, Field(pattern=r"^[a-f0-9]{64}$")]
Identifier = Annotated[str, Field(pattern=r"^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$")]
Title = Annotated[str, Field(min_length=1, max_length=80, pattern=r"^[^\x00-\x1F\x7F]+$")]


class Recording(Strict):
    kind: Literal["workspace"]
    fingerprint: Fingerprint


class TableDemo(Strict):
    kind: Literal["table"]
    revision: Fingerprint
    program: Program


class Draft(Strict):
    kind: Literal["draft"]
    id: Identifier
    version: int = Field(ge=1)


class Variant(Strict):
    kind: Literal["variant"]
    id: Identifier
    digest: Fingerprint
    program: Program


Review = Recording | TableDemo | Draft | Variant


class Approval(Strict):
    ticket: Identifier
    digest: Fingerprint
    approve: bool
    title: Title

    @model_validator(mode="after")
    def explicit(self):
        ensure(self.approve is True, "APPROVAL_REQUIRED")
        return self


class Remove(Strict):
    digest: Fingerprint


class Execution(Strict):
    digest: Fingerprint
    request: Identifier
    batch: Literal["sample", "changed"]
    message: Message | None = None
    edit: Edit | None = None

    @model_validator(mode="after")
    def exclusive(self):
        ensure(not self.message or (self.batch == "sample" and not self.edit), "CONFLICTING_INPUTS")
        return self


def ledger_program(steps: list[Step]) -> Program:
    """Generalize a checked message to every input row, never pin its PO or numeric values."""
    validate_steps(steps)
    left, right = ("billed", "$amount") if "forward" in steps else ("amount", "$billed")
    return Program(source="orders", steps=[
        {"skill": "compute", "args": [left, "-", right, "delta"]},
        {"skill": "select", "args": ["invoice", "code", "billed", "amount", "delta"]},
    ])


def revised_recipe(steps: list[Step] | None, program: Program) -> list[Step] | None:
    # Preserve visual replay only for equivalent bindings (including an explicit sign change).
    if steps:
        for sign in ("forward", "reverse"):
            changed = [sign if s in ("forward", "reverse") else s for s in steps]
            if ledger_program(changed) == program:
                return changed
    return None


def checked_table(catalog: dict, program: Program):
    """Workspace sends a normalized operation list, with no SQL or arbitrary text criteria."""
    ensure(program.source == "orders", "INVALID_SOURCE")
    rows = catalog["tables"]["orders"]["rows"]
    for step in program.steps:
        ensure(step.skill in {"filter", "sort", "compute", "take", "select"}, "INVALID_STEP")
        if step.skill == "filter" and len(step.args) == 3:
            key, _, value = step.args
            if key not in {"amount", "billed", "delta"}:
                ensure(any(row.get(key) == value for row in rows), "UNKNOWN_SAMPLE")
        if step.skill == "compute":
            ensure(step.args[-1] in {"delta", "result"}, "INVALID_OUTPUT")


def select_invoice(message: Message, rows: list[dict]) -> list[dict]:
    matching = [row for row in rows if row["code"] == message.code]
    ensure(len(matching) == 1 and matching[0]["billed"] == message.billed, "UNKNOWN_ORDER")
    return [matching[0] | {"invoice": message.invoice}]
