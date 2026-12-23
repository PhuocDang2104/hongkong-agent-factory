"""Server-owned workflow. Only a named human action may advance either approval gate."""

from copy import deepcopy
from datetime import datetime, timedelta, timezone
import re
from uuid import uuid4

from factory.application.ports.studio import Conflict, SupplierConfig, TrackerCommand
from factory.domain.supplier import reconcile, reminder


ICT = timezone(timedelta(hours=7), "Asia/Ho_Chi_Minh")


def idle():
    return {"revision": 0, "phase": "idle", "config": SupplierConfig().model_dump(),
            "scheduled": False, "runId": "", "at": 0, "provider": "Local rules", "rows": [], "drafts": []}


def due(state, now):
    """One catch-up run at most per local calendar day. Human work always takes priority."""
    if not state["scheduled"] or state["phase"] != "complete":
        return False
    local = now.astimezone(ICT)
    last = datetime.fromtimestamp(state["at"] / 1000, ICT)
    return local.hour >= state["config"]["hour"] and last.date() < local.date()


def protect(body):
    masked = re.sub(r"[^\s@]+@[^\s@]+", "[email]", body)
    masked = re.sub(r"(?i)((?:password|mật khẩu|secret|api[_ -]?key|token)\s*[:=]\s*)\S+", r"\1[masked]", masked)
    return re.sub(r"\+?(?:\d[ .()-]?){7,}\d", "[masked]", masked).strip()


def record_draft(state, cmd):
    target = next((d for d in state["drafts"] if d["id"] == cmd.id), None)
    if state["phase"] != "drafts" or not target:
        raise Conflict()
    if cmd.action == "send" and target["status"] == "approved":
        target["status"] = "sent"
    elif cmd.action == "reject" and target["status"] in {"pending", "approved"}:
        target["status"] = "rejected"
    elif cmd.action == "approve" and target["status"] == "pending":
        if cmd.body is not None:
            target["body"] = protect(cmd.body)
        target["status"] = "approved"
    else:
        raise Conflict()
    if all(d["status"] in {"sent", "rejected"} for d in state["drafts"]):
        state["phase"] = "complete"


def advance(previous: dict, cmd: TrackerCommand, now: datetime, notes=None, *, automatic=False):
    if cmd.revision != previous["revision"]:
        raise Conflict()
    phase = previous["phase"]
    state = deepcopy(previous)
    ms = int(now.timestamp() * 1000)
    action = cmd.action
    if automatic:
        if action != "run" or not due(previous, now):
            raise Conflict()
        cfg = SupplierConfig.model_validate(previous["config"])
        state.update(phase="review", runId=str(uuid4()), at=ms, rows=reconcile(cfg, notes or {}),
                     drafts=[], provider="OpenAI · gpt-6-luna" if notes else "Local rules")
    elif action == "preview":
        cfg = cmd.config
        state.update(phase="preview", runId=str(uuid4()), at=ms, config=cfg.model_dump(),
                     rows=reconcile(cfg, notes or {}), drafts=[], scheduled=False,
                     provider="OpenAI · gpt-6-luna" if notes else "Local rules")
    elif action == "run":
        if phase != "preview" or (cmd.config and cmd.config.model_dump() != state["config"]):
            raise Conflict()
        # Release exactly the reviewed snapshot, including any source annotations.
        state.update(phase="review", at=ms)
    elif action == "review":
        if phase != "review":
            raise Conflict()
        cfg = SupplierConfig.model_validate(state["config"])
        state["drafts"] = [reminder(row, cfg.language) for row in state["rows"]
                           if cfg.gmail and not row["ready"] and row["days"] >= cfg.reminderDays]
        state["phase"] = "drafts" if state["drafts"] else "complete"
    elif action in {"schedule", "pause"}:
        enable = action == "schedule"
        if phase not in {"review", "drafts", "complete"} or state["scheduled"] == enable:
            raise Conflict()
        state["scheduled"] = enable
    else:
        record_draft(state, cmd)
    state["revision"] += 1
    return state, receipt(state, "daily" if automatic else action, ms)


def receipt(state, action, ms):
    label = {"preview": "Preview", "run": "Run", "daily": "Daily run", "review": "Sheet reviewed",
             "approve": "Draft approved", "reject": "Draft declined", "send": "Sent to local outbox",
             "schedule": "Schedule enabled", "pause": "Schedule paused"}[action]
    ready = sum(r["ready"] for r in state["rows"])
    pending = sum(d["status"] in {"pending", "approved"} for d in state["drafts"])
    sent = sum(d["status"] == "sent" for d in state["drafts"])
    rows = f"{len(state['rows'])} contracts · {ready} ready"
    reminders = f"{pending} reminders open · {sent} in local outbox"
    detail = reminders if action in {"approve", "reject", "send", "review"} else rows
    return {"at": ms, "version": 1, "trigger": label, "action": "sourcing",
            "summary": f"{label} · {detail}", "lines": [rows, reminders], "next": "",
            "status": "COMPLETED" if state["phase"] == "complete" else "REVIEW"}
