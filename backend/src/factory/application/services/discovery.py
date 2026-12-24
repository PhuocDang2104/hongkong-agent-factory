"""An ephemeral, read-only design conversation. The execution graph owns all writes."""
from functools import partial
from typing import TypedDict, get_args

from langgraph.graph import END, START, StateGraph

from factory.application.ports.studio import Native
from factory.bfsi import LIBRARIES
from factory.sovereign.departments import DEPARTMENTS
from factory.sovereign.design import CONTRACTS, STRATEGY, acceptance, contract
from .workflow_assistant import Question, mask

SKILLS = list(get_args(Native))
# A field named "code" is local to each register. Expose only verified foreign keys.
RELATIONS = {
    "requests.vendor": "vendors.code", "quotes.request": "requests.code", "orders.request": "requests.code",
    "quotes.vendor": "vendors.code", "orders.vendor": "vendors.code", "incidents.service": "services.code",
    "balances.terminal": "terminals.code", "journals.terminal": "terminals.code",
    "disputes.transaction": "journals.code", "actions.finding": "findings.code", "proofs.action": "actions.code",
}


def discovery_context(question: Question, role: str, items: dict) -> dict:
    session = items.get("session:" + question.desk, {})
    bank = LIBRARIES[role]()
    # Schema and counts are sufficient for discovery. Never transmit a register row or another thread.
    registers = {key: {"count": len(rows), "fields": list(rows[0]) if rows else []}
                 for key, rows in bank.items() if key not in {"profile", "policies"} and isinstance(rows, list)}
    policies = [{k: row[k] for k in ("code", "en", "title", "owner", "rule")} for row in bank["policies"]]
    agents = [mask(s["versions"][-1]["spec"]["title"]) for key, s in items.items()
              if key.startswith("session:") and s.get("versions") and not items.get("deleted:" + key[8:])]
    prior = session.get("intake") or {}
    draft = {k: prior[k] for k in ("kind", "codes", "depth", "skills") if prior.get(k)}
    if prior.get("request"):
        draft["goal"] = mask(prior["request"])
    if spec := prior.get("spec"):
        draft.update(title=mask(spec["title"]), layout=spec["layout"],
                     fields=[mask(f["name"]) for f in spec["fields"]])
    selected = [s if isinstance(s, str) else mask(s["name"]) for s in session.get("skills") or []]
    return {
        "workspace": {"role": role, "registers": registers, "policies": policies,
                      "agents": agents[:32], "skills": SKILLS,
                      "custom_skills": [mask(s["name"]) for s in items.get("recipes", [])[:24]],
                      "sets": [mask(s["name"]) for s in items.get("sets", [])[:24]]},
        "selected_skills": selected, "pending": draft,
        "recent_conversation": [{"speaker": row["role"], "message": mask(row["text"][:1200])}
                                for row in session.get("messages", [])[-16:]],
        "ui_language": question.lang, "latest_question": mask(question.prompt),
    }


class Consultation(TypedDict):
    context: dict
    request: dict
    findings: dict


def _department(state: Consultation, key: str) -> dict:
    context, request = state["context"], state["request"]
    workspace = context["workspace"]
    kind = request["pattern"]
    known = kind in CONTRACTS
    available = workspace["registers"]
    sources = {k: available[k] for k in request["registers"] if k in available}
    missing = sorted(set(request["registers"]) - sources.keys())
    skills = list(dict.fromkeys(context["selected_skills"] + request["skills"]))
    if key == "product_business":
        result = {"goal": request["goal"], "pending": context["pending"],
                  "acceptance": acceptance(kind) if known else
                  {"cases": ["complete", "missing input", "duplicate", "exception"], "check": "traceable output"}}
    elif key == "architecture":
        # A reference pattern is not proof of a published release or a live connector.
        strategy = STRATEGY.evaluate(
            {"unknown": bool(missing), "available": bool(skills)}, list(sources) + skills + missing)
        result = {"schema": sources, "unavailable": missing, "suggested_strategy": strategy,
                  "reference_only": contract(kind) if known else None,
                  "joins": {a: b for a, b in RELATIONS.items()
                            if a.split(".")[0] in sources and b.split(".")[0] in sources}}
    elif key == "engineering":
        result = {"selected_and_suggested": skills, "inputs": list(sources),
                  "canvas": ["input", *skills, "output"], "layouts": ["Table", "Board", "Calculator"],
                  "policy_brief": "HTML with source links for confirmed policy IDs"}
    elif key == "quality_risk":
        result = {"unavailable": missing, "human_review": "hitl" in skills,
                  "controls": [p for p in workspace["policies"] if p["code"] in request["policies"]],
                  "cases": acceptance(kind)["cases"] if known else "empty, duplicate, stale, unauthorized",
                  "required": ["confirm before build", "review outputs", "no external delivery or signing"]}
    else:
        result = {"stage": "awaiting confirmation" if context["pending"] else "discussion",
                  "sequence": ["confirm scope", "build", "preview", "review", "run manually"],
                  "inspect": "Activity and output nodes", "schedule": "agent settings, explicit opt-in"}
    return {"findings": {**state["findings"], key: result}}


def _next(state: Consultation) -> str:
    requested = state["request"]["departments"]
    return next((k for k in DEPARTMENTS if k in requested and k not in state["findings"]), END)


def _graph():
    graph = StateGraph(Consultation)
    for key in DEPARTMENTS:
        graph.add_node(key, partial(_department, key=key))
        graph.add_conditional_edges(key, _next)
    graph.add_conditional_edges(START, _next)
    return graph.compile()


consultation = _graph()
