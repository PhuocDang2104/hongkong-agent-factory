"""A recording describes bindings, never browser instructions or fixed sample values."""
from typing import Literal

from pydantic import Field

from .sheets import Edit, Program, Strict, compile_sheet, ensure
from .workflow import digest

Step = Literal["read", "search", "lookup", "price", "invoice", "po", "billed", "amount",
               "forward", "reverse", "save"]
MONEY = 999_999_999_999


class Message(Strict):
    invoice: str = Field(pattern=r"^[A-Z]{1,6}-[0-9]{1,6}$")
    code: str = Field(pattern=r"^PO-[0-9]{1,6}$")
    billed: int = Field(ge=0, le=MONEY)


class Row(Message):
    amount: int = Field(ge=0, le=MONEY)
    delta: int = Field(ge=-MONEY, le=MONEY)


class Check(Strict):
    revision: str = Field(pattern=r"^[0-9a-f]{64}$")
    message: Message
    steps: list[Step] = Field(min_length=10, max_length=10)
    row: Row


def orders(catalog):
    rows = [{k: row[k] for k in ("code", "invoice", "request", "vendor", "amount", "billed")}
            for row in catalog["tables"]["orders"]["rows"]]
    # The practice message is independent of the source PO and other graph exercises.
    for row in rows:
        if row["invoice"] == "HD-008" and row["code"] == "PO-008" and row["amount"] == 240_000_000:
            row["billed"] = 240_080_000
    return {"revision": catalog["revision"], "source": catalog["source"], "orders": rows}


def validate_steps(steps: list[Step]):
    required = {"read": set(), "search": {"read"}, "lookup": {"search"}, "price": {"lookup"},
                "invoice": {"read"}, "po": {"read"}, "billed": {"read"}, "amount": {"price"},
                "forward": {"billed", "amount"}, "reverse": {"billed", "amount"}}
    seen = set()
    ensure(steps[-1] == "save", "MISSING_SAVE")
    for step in steps[:-1]:
        ensure(step in required and step not in seen and required[step] <= seen, "BAD_RECORDING")
        seen.add(step)
    ensure(seen >= set(required) - {"forward", "reverse"}, "MISSING_FIELD")
    ensure(len(seen & {"forward", "reverse"}) == 1, "BAD_FORMULA")


def compile_recording(catalog, check: Check):
    validate_steps(check.steps)
    msg = check.message
    matches = [r for r in catalog["tables"]["orders"]["rows"] if r["code"] == msg.code]
    ensure(len(matches) == 1, "UNKNOWN_PO")
    left, right = ("billed", "amount") if "forward" in check.steps else ("amount", "billed")
    program = Program(source="orders", steps=[
        {"skill": "filter", "args": ["code", "=", msg.code]},
        {"skill": "compute", "args": [left, "-", "$" + right, "delta"]},
        {"skill": "select", "args": ["code", "billed", "amount", "delta"]},
    ])
    spec = compile_sheet(catalog, program)
    edit = Edit(code=msg.code, field="billed", value=msg.billed)
    return program, edit, spec["digest"]


def checked_row(check: Check, rows: list[dict], plan: str):
    ensure(len(rows) == 1, "BAD_RESULT")
    row = rows[0] | {"invoice": check.message.invoice}
    ensure(row == check.row.model_dump(), "RESULT_MISMATCH")
    return {"row": row, "revision": check.revision, "program": plan,
            "fingerprint": digest([plan, check.revision, row, check.steps])}

class PlanInput(Strict):
    revision: str = Field(pattern=r"^[0-9a-f]{64}$")
    message: Message
    demonstration: list[Step] = Field(min_length=10, max_length=10)
    duplicate: bool


class Plan(Strict):
    actions: list[Step | Literal["database", "sheets"]]
    order: str
    delta: int | None
    outcome: Literal["match", "review", "missing", "duplicate"]


def verify_plan(task: PlanInput, orders: list[dict], plan: Plan):
    """Reject an incorrect proposal before the first click. No inferred selectors or free text."""
    msg = task.message
    matching = [row for row in orders if row["code"] == msg.code]
    if task.duplicate or len(matching) != 1:
        stop = "duplicate" if task.duplicate else "missing"
        expected = ["read"] if task.duplicate else ["read", "database", "search", "lookup"]
        ensure(plan.outcome == stop and plan.actions == expected and plan.delta is None
               and plan.order == "", "UNSAFE_STOP")
        return
    diff = msg.billed - matching[0]["amount"]
    sign = 1 if "forward" in task.demonstration else -1
    ensure(plan.delta == diff * sign and plan.order == msg.code, "BAD_BINDING")
    ensure(plan.outcome == ("review" if diff else "match"), "BAD_OUTCOME")
    # Preserve the operator's column order and polarity, including interleaved tools.
    tab = "messages"
    sequence = []
    for action in task.demonstration:
        dest = "messages" if action == "read" else "database" if action in ("search", "lookup", "price") else "sheets"
        if tab != dest:
            tab = dest
            sequence.append(dest)
        sequence.append(action)
    ensure(plan.actions == sequence, "BAD_ACTIONS")
