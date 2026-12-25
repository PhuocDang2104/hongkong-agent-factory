"""A recording describes bindings, never browser instructions or fixed sample values."""
from typing import Literal

from pydantic import Field

from .sheets import Strict, ensure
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
    run: str | None = Field(default=None, pattern=r"^[a-f0-9]{32}$")


def orders(catalog):
    rows = [{k: row[k] for k in ("code", "invoice", "request", "vendor", "amount", "billed")}
            for row in catalog["tables"]["orders"]["rows"]]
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


def replay_actions(steps: list[Step]):
    # Preserve the operator's column order and polarity, including interleaved tools.
    tab = "messages"
    sequence = []
    for action in steps:
        dest = "messages" if action == "read" else "database" if action in ("search", "lookup", "price") else "sheets"
        if tab != dest:
            tab = dest
            sequence.append(dest)
        sequence.append(action)
    return sequence


def fingerprint(steps, revision, row, release):
    return digest([release, revision, row, steps])


class PlanInput(Strict):
    revision: str = Field(pattern=r"^[0-9a-f]{64}$")
    message: Message
    demonstration: list[Step] = Field(min_length=10, max_length=10)
    duplicate: bool
    job: str | None = Field(default=None, pattern=r"^[a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12}$")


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
    ensure(plan.actions == replay_actions(task.demonstration), "BAD_ACTIONS")
