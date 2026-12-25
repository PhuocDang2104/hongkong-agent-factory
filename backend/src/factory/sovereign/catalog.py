"""Read-only interface metadata and validated presets for existing registered tools."""

import re

from factory.domain.errors import require
from factory.domain.workflow import digest

from . import compiler
from .db import uid
from .knowledge_store import mask


# Keys match the pre-existing Skills/Tools previews. The optional intent interface
# is private to assistant queries, never a SmartBot-generated execution command.
VNPT = (
    ("stt", "SmartVoice", "Speech to Text · STT", "stt", ("audio",), "transcript"),
    ("tts", "SmartVoice", "Text to Speech · TTS", "tts", ("text",), "voice.script.preview"),
    ("conversationSummary", "SmartVoice", "Conversation Summarization", "conversation-summary",
     ("transcript",), "conversation.summary"),
    ("ocr", "SmartReader", "OCR", "ocr", ("document.image",), "document.text"),
    ("informationExtraction", "SmartReader", "Information Extraction", "extract",
     ("document.image", "template.id"), "document.fields"),
    ("documentSummary", "SmartReader", "Document Summarization", "summarize",
     ("document.text",), "document.summary"),
    ("vnSocial", "vnSocial", "vnSocial Account", "account", ("topic.export",), "topics"),
    ("sentiment", "vnSocial", "Sentiment Analysis", "sentiment",
     ("social.post",), "sentiment.label"),
    ("smartbotIn", "SmartBot", "Ingest", "ingest", ("channel", "message"), "workflow.message"),
    ("smartbotRag", "SmartBot", "SmartBOT RAG", "rag", ("question", "scoped.documents"), "cited.answer"),
    ("smartbotIntent", "SmartBot", "Intent Classification", "intent",
     ("consent", "query"), "intent.label"),
    ("smartbotReply", "SmartBot", "Reply", "reply", ("channel", "agent.output"), "reply.draft"),
    ("smartbotNotify", "SmartBot", "Notify", "notify", ("channel", "event"), "notification.draft"),
)
TITLES = {
    "message": "Read sample message", "deduplicate": "Check posted invoices",
    "lookup.po": "Match purchase order", "subtract": "Subtract amounts", "ledger.row": "Prepare sheet row",
    "discover": "Discover feeds", "fetch": "Fetch approved pages", "extract": "Extract article text",
    "compare": "Compare revisions", "verify": "Verify claims", "update": "Update knowledge",
    "gmail.draft": "Gmail draft", "telegram.draft": "Telegram draft", "ariba": "Read Ariba contract",
    "risk": "Read risk gates", "supplier": "Read supplier master", "mail": "Read selected contact history",
    "join": "Match verified keys", "reconcile": "Reconcile supplier status", "board": "Update status board",
    "handoff": "Project waiting cases", "receive": "Read waiting cases", "eligibility": "Reminder eligibility",
    "nudge": "Draft internal reminder", "ocr": "Read trade documents", "check": "Compare checklist",
    "request": "Request a supplement", "referral": "Refer to specialist", "observed": "Show observations",
    "approval": "Human approval", "recheck": "Revalidate sources", "queue": "Queue approved intent",
    "output": "Run results", "digest": "Digest with citations", "summarize": "Summary preview",
    "smart.digest": "Summary with template fallback", "backup.digest": "Digest with summary fallback",
}


def catalog() -> list[dict]:
    rows = []
    for skill, item in compiler.CATALOG.items():
        name = skill.split("@")[0]
        rows.append({
            "skill": skill, "title": TITLES[name], "tool": item.tool,
            "inputs": list(item.inputs), "output": item.output, "config": compiler.FIELDS.get(skill, {}).copy(),
            "provider": "ATOMS", "family": "Factory", "model": item.model, "mode": "FIXTURE",
            "uses_llm": item.uses_llm, "processing": "Local fixture", "remote_quota": 0,
            "can_derive": skill in compiler.FIELDS, "permissions": list(item.permissions),
        })
    for key, family, title, action, inputs, output in VNPT:
        intent = key == "smartbotIntent"
        rows.append({
            "skill": f"vnpt.{key}@1", "adapter": key, "title": title, "family": family,
            "tool": f"{family.lower()}.{action}@1", "inputs": list(inputs), "output": output,
            "provider": "VNPT", "mode": "UNAVAILABLE" if intent else "FIXTURE",
            "model": "structured-label-only" if intent else "preview@1",
            "uses_llm": key in {"conversationSummary", "documentSummary", "smartbotRag"},
            "processing": "Private gateway only" if intent else "Local preview",
            "remote_quota": 0, "config": {}, "can_derive": False, "permissions": [],
            "consent_required": intent, "draft_only": key in {"smartbotReply", "smartbotNotify"},
            "private_adapter": {"ocr": "ocr", "stt": "stt", "smartbotIntent": "intent"}.get(key),
        })
    return rows


def derive(db, skill, title, config):
    """Persist a preset, never register executable code or replace a workflow or release."""
    require(db.can("build"), "BUILD_FORBIDDEN")
    compiler.validate_config(skill, config)
    require(skill in compiler.FIELDS, "LOCKED_SKILL", 422)
    require(isinstance(title, str) and re.fullmatch(r"[\w][\w .()·–-]{0,79}", title.strip())
            and mask(title) == title, "INVALID_TITLE", 422)
    item = compiler.CATALOG[skill]
    require(all(db.can(name) for name in item.permissions), "PERMISSION_REQUIRED")
    payload = {"skill": skill, "title": title.strip(), "tool": item.tool, "config": config.copy(),
               "version": 1, "mode": "FIXTURE"}
    return db.put("skill", {**payload, "id": uid(), "digest": digest(payload)})
