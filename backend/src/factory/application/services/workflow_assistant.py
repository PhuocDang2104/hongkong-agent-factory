"""Build a read-only view for Workflow Assistant. Never include execution rows or mail bodies."""
import re
from typing import Literal

from pydantic import Field

from factory.application.ports.studio import SUPPLIER, Key, Model, SupplierConfig
from factory.bfsi import LIBRARIES


class Question(Model):
    desk: Key
    prompt: str = Field(min_length=1, max_length=700)
    lang: Literal["en", "vi"]
    mode: Literal["ask", "scope"] = "ask"


def mask(text: str) -> str:
    text = re.sub(r"(?i)\b(password|token|secret|api[_ -]?key|mật khẩu)\s*[:=]\s*\S+", "[secret]", text)
    text = re.sub(r"[\w.+-]+@[\w.-]+\.\w+", "[email]", text)
    return re.sub(r"\+?\d(?:[\s.-]?\d){7,}", "[number]", text)


def supplier_view(config: SupplierConfig):
    sources = {
        "Ariba contracts": "SAP Ariba contract ID, revision, supplier ID, subject, stage and owner.",
        "Risk platform": "Risk assessment, review status and revision. Use the latest assessment.",
        "Supplier list": "Supplier ID and active status looked up directly in a sheet (RAG).",
    }
    if config.mail:
        sources["Mail inbox"] = "Incoming email threads about the contract, pending step and next owner."
    return {
        "agent": "Supplier Status Tracker",
        "inputs": sources,
        "provenance": "Read-only synthetic ACB workspace snapshots. No live SAP, risk or mail connection.",
        "tools": {
            "VNPT Extract after SAP": config.extract,
            "VNPT Summary after inbox": config.mail and config.mailSummary,
            "implementation": "OpenAI substitute when configured, local rules otherwise. No live VNPT call.",
        },
        "workflow": "Match records by contract and supplier ID, filter, then produce a Status sheet "
                    "with links back to each source record. Ready to sign requires a final contract, "
                    "active supplier and latest risk cleared. A person signs outside ATOMS.",
        "reminders": "Gmail drafts for eligible follow-ups. Review each draft and separately click Send "
                     "to record delivery in the internal outbox only." if config.gmail else "Disabled",
        "config": config.model_dump(exclude={"owner"}),
        "owner_filter_active": bool(config.owner),
        "controls": "Preview, Approve & run, review Status sheet. Extra checks pause on their task. "
                    "Add skill lets a user drop Human-in-the-loop on a task. verifySend adds a gate per message. "
                    "Daily schedule uses ICT in the settings gear. A configured hour does not imply it is enabled.",
    }


def context(question: Question, role: str, items: dict):
    session = items.get("session:" + question.desk, {})
    history = [{"speaker": row["role"], "message": mask(row["text"][:800])}
               for row in session.get("messages", [])[-6:]]
    if question.mode == "scope":
        workflow = {"policy_library": [{k: p[k] for k in ("code", "title", "en", "owner", "terms")}
                                       for p in LIBRARIES[role]()["policies"]],
                    "selection": {k: v for k, v in (session.get("intake") or {}).items() if k != "request"}}
    elif question.desk == SUPPLIER:
        workflow = supplier_view(SupplierConfig.model_validate(items.get("supplierConfig", {})))
    else:
        revision = session["versions"][-1]
        record = items.get("desk:" + question.desk, {})
        graph = items.get("flow:" + question.desk) or record.get("workflow") or {}
        workflow = {
            "agent": mask(revision["spec"]["title"]), "goal": mask(revision["request"][:700]),
            "policy": revision.get("policy"),
            "fields": [mask(f["name"]) for f in revision["spec"]["fields"]],
            "nodes": [{"id": n["id"], "skill": n["data"]["skill"], "label": mask(n["data"].get("label") or "")}
                      for n in graph.get("nodes", [])[:40]],
            "connections": [(e["source"], e["target"]) for e in graph.get("edges", [])[:60]],
            "operation": record.get("settings", {}).get("action"),
        }
        if revision.get("policy"):
            workflow["source"] = "Read-only ACB policy register, filtered to the confirmed IDs. HTML with PDF/DOCX links."
    return {"workflow": workflow, "recent_conversation": history, "ui_language": question.lang,
            "latest_question": mask(question.prompt)}
