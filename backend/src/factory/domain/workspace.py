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
    return {"revision": catalog["revision"], "source": catalog["source"],
            "orders": [{k: row[k] for k in ("code", "invoice", "request", "vendor", "amount", "billed")}
                       for row in catalog["tables"]["orders"]["rows"]]}


def compile_recording(catalog, check: Check):
    required = {"read": set(), "search": {"read"}, "lookup": {"search"}, "price": {"lookup"},
                "invoice": {"read"}, "po": {"read"}, "billed": {"read"}, "amount": {"price"},
                "forward": {"billed", "amount"}, "reverse": {"billed", "amount"}}
    seen = set()
    ensure(check.steps[-1] == "save", "MISSING_SAVE")
    for step in check.steps[:-1]:
        ensure(step in required and step not in seen and required[step] <= seen, "BAD_RECORDING")
        seen.add(step)
    ensure(seen >= set(required) - {"forward", "reverse"}, "MISSING_FIELD")
    ensure(len(seen & {"forward", "reverse"}) == 1, "BAD_FORMULA")
    msg = check.message
    matches = [r for r in catalog["tables"]["orders"]["rows"] if r["code"] == msg.code]
    ensure(len(matches) == 1, "UNKNOWN_PO")
    left, right = ("billed", "amount") if "forward" in seen else ("amount", "billed")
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
