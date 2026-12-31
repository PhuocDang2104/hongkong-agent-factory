"""Select bounded actions for a single new synthetic message. No DOM, free-form cells or raw chat."""
import json

from factory.domain.workspace import Plan, PlanInput
from factory.sovereign.gateway import call
from factory.sovereign.model_config import MODEL

SERVICE = "ultrafast"
INSTRUCTIONS = """You operate ATOMS, a three-tab practice workspace. Learn from the user's observed
operations, then plan one new invoice. Values come only from this message and the matching PO. Tab
order and database row positions may change. Do not guess. Start on Messages.
Return actions in observed order. Read the message with read. Switch tabs only when necessary,
using database or sheets before the first action in a different tab. In Database, search pastes
the PO number, lookup runs the query, price copies the matched total. In Sheets, invoice fills A,
po fills B, billed fills C, amount fills D. Use forward for C-D or reverse for D-C. End with save.
Resolve a duplicate first: only read, outcome duplicate. If the PO does not resolve uniquely:
read, database, search, lookup, outcome missing. For either stop return order="" and delta=null.
Otherwise order is the exact PO code. Compute the signed integer delta using the demonstrated
direction. Use match for zero and review for all other differences, regardless of size or sign.
Amounts are integer VND. Never infer why an amount differs."""
OBSERVED = {
    "read": "read invoice message", "search": "paste PO key", "lookup": "run query", "price": "copy order total",
    "invoice": "A = invoice ID", "po": "B = PO key", "billed": "C = invoice total", "amount": "D = order total",
    "forward": "E = C - D", "reverse": "E = D - C", "save": "write row",
}


def propose(task: PlanInput, orders: list[dict], model=MODEL, tier=SERVICE):
    evidence = {"observed": [OBSERVED[k] for k in task.demonstration], "message": task.message.model_dump(),
                "duplicate": task.duplicate, "orders": [{k: row[k] for k in ("code", "amount")} for row in orders]}
    data, usage = call("responses", model=model, instructions=INSTRUCTIONS, store=False,
                       service_tier=tier, reasoning={"effort": "low" if model.endswith("sol") else "none"},
                       input=json.dumps(evidence, separators=(",", ":")), max_output_tokens=800,
                       text={"format": {"type": "json_schema", "name": "workspace_actions",
                                        "strict": True, "schema": Plan.model_json_schema()}})
    if data["status"] != "completed":
        raise ValueError("PLAN_INCOMPLETE")
    raw = next(part["text"] for item in data["output"] for part in item.get("content", [])
               if part["type"] == "output_text")
    return Plan.model_validate_json(raw), {**usage, "tier": data.get("service_tier", "unknown")}


class ActionPlanner:
    def plan(self, task: PlanInput, orders: list[dict]):
        return propose(task, orders)
