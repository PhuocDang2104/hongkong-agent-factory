"""Server-owned workflow. Only a named human action may advance either approval gate."""

from copy import deepcopy
from datetime import datetime
import re
from uuid import uuid4

from factory.application.ports.studio import Conflict, SupplierConfig, TrackerCommand, every_day
from factory.domain.privacy import mask_identity
from factory.domain.runs import HKT
from factory.domain.supplier import execution_order, reconcile, reminder


WEEKDAYS = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")


def idle():
    return {"revision": 0, "phase": "idle", "config": SupplierConfig().model_dump(),
            "scheduled": False, "scheduleDays": every_day(), "runId": "", "at": 0,
            "provider": "Local rules", "rows": [], "drafts": []}


def _schedule_time(state):
    return state.get("scheduleTime") or f"{state['config']['hour']:02d}:00"


def due(state, now):
    """One catch-up run at most per local calendar day. Human work always takes priority."""
    if not state["scheduled"] or state["phase"] != "complete":
        return False
    local = now.astimezone(HKT)
    if "scheduleDays" in state and local.isoweekday() not in state["scheduleDays"]:
        return False
    last = datetime.fromtimestamp(state["at"] / 1000, HKT)
    return local.strftime("%H:%M") >= _schedule_time(state) and last.date() < local.date()


def prepare_reminders(state, cfg):
    state["drafts"] = [reminder(row, cfg.language) for row in state["rows"]
                       if cfg.gmail and not row["ready"] and row["days"] >= cfg.reminderDays]
    state["phase"] = "drafts" if state["drafts"] else "complete"


def next_check(state):
    """Release the immutable preview in workflow order, regardless of drag order."""
    cfg = SupplierConfig.model_validate(state["config"])
    tasks = execution_order(cfg)
    step = next((key for key in tasks if key in cfg.checks and key not in state["accepted"]), None)
    state.update(holding=step, phase="checkpoint" if step else "review")
    # Only a manual approval of this exact preview can replace the second sheet check.
    if not step and not cfg.reviewSheet and state.get("sheetConfirmed"):
        prepare_reminders(state, cfg)


def protect(body):
    masked = re.sub(r"[^\s@]+@[^\s@]+", "[email]", mask_identity(body))
    masked = re.sub(r"(?i)((?:password|mật khẩu|secret|api[_ -]?key|token)\s*[:=]\s*)\S+", r"\1[masked]", masked)
    return re.sub(r"\+?(?:\d[ .()-]?){7,}\d", "[masked]", masked).strip()


def protect_saved_drafts(state):
    """Also protect old, already approved drafts on reads and before release."""
    for draft in state.get("drafts", []):
        draft["body"] = mask_identity(draft["body"])
    return state


def record_draft(state, cmd):
    target = next((d for d in state["drafts"] if d["id"] == cmd.id), None)
    if state["phase"] != "drafts" or not target:
        raise Conflict()
    if cmd.action == "release" and target["status"] == "approved" and state["config"].get("verifySend"):
        if target.get("released"):
            raise Conflict()
        target["released"] = True
    elif cmd.action == "send" and target["status"] == "approved":
        if state["config"].get("verifySend") and not target.get("released"):
            raise Conflict()
        target["status"] = "sent"
    elif cmd.action == "reject" and target["status"] in {"pending", "approved"}:
        target["status"] = "rejected"
    elif cmd.action == "approve" and target["status"] == "pending":
        target["body"] = protect(cmd.body if cmd.body is not None else target["body"])
        # Send-only review combines the content lock and release at Send.
        # A distinct manual send command is still required for the internal outbox.
        target["status"] = "approved"
        if state["config"].get("verifySend") and not state["config"].get("reviewDraft", True):
            target["released"] = True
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
    if automatic or action == "preview":
        state["evidence"] = {}
        state.pop("sheetConfirmed", None)
    if automatic:
        if action != "run" or not due(previous, now):
            raise Conflict()
        cfg = SupplierConfig.model_validate(previous["config"])
        state.update(phase="review", runId=str(uuid4()), at=ms, rows=reconcile(cfg, notes or {}, state["evidence"]),
                     drafts=[], provider="Model API" if notes else "Local rules")
    elif action == "preview":
        cfg = cmd.config
        state.update(phase="preview", runId=str(uuid4()), at=ms, config=cfg.model_dump(),
                     rows=reconcile(cfg, notes or {}, state["evidence"]), drafts=[], scheduled=False,
                     provider="Model API" if notes else "Local rules")
    elif action == "run":
        if phase != "preview" or (cmd.config and cmd.config != SupplierConfig.model_validate(state["config"])):
            raise Conflict()
        # Release exactly the reviewed snapshot, including any source annotations.
        state.update(phase="review", at=ms, sheetConfirmed=not state["config"].get("reviewSheet", True))
    elif action in {"accept_step", "decline_step"}:
        if phase != "checkpoint" or state.get("holding") != cmd.step:
            raise Conflict()
        if action == "accept_step":
            state["accepted"].append(cmd.step)
            next_check(state)
        else:
            state.update(phase="stopped", scheduled=False)
    elif action == "review":
        if phase != "review":
            raise Conflict()
        cfg = SupplierConfig.model_validate(state["config"])
        prepare_reminders(state, cfg)
    elif action in {"schedule", "pause"}:
        enable = action == "schedule"
        if phase not in {"checkpoint", "review", "drafts", "complete"}:
            raise Conflict()
        time_changed = cmd.time is not None and cmd.time != _schedule_time(state)
        days_changed = cmd.scheduleDays is not None and cmd.scheduleDays != state.get("scheduleDays", every_day())
        if state["scheduled"] == enable and not (time_changed or days_changed):
            raise Conflict()
        if cmd.time:
            state["scheduleTime"] = cmd.time
        if cmd.scheduleDays is not None:
            state["scheduleDays"] = cmd.scheduleDays.copy()
        state["scheduled"] = enable
    else:
        record_draft(state, cmd)
    if action in {"run", "preview"}:
        state.update(holding=None, accepted=[])
        if action == "preview":
            state["scheduleTime"] = f"{state['config']['hour']:02d}:{state['config']['minute']:02d}"
            state["scheduleDays"] = state["config"]["scheduleDays"].copy()
        else:
            next_check(state)
    state["revision"] += 1
    return state, receipt(state, "automatic" if automatic else action, ms)


def receipt(state, action, ms):
    days = state.get("scheduleDays", every_day())
    daily = len(days) == len(WEEKDAYS)
    label = {"preview": "Preview", "run": "Run", "review": "Sheet reviewed",
             "automatic": "Daily run" if daily else "Scheduled run",
             "approve": "Draft approved", "release": "Delivery approved", "reject": "Draft declined", "send": "Sent to local outbox",
             "accept_step": "Task approved", "decline_step": "Task declined",
             "schedule": "Schedule enabled", "pause": "Schedule paused"}[action]
    ready = sum(r["ready"] for r in state["rows"])
    pending = sum(d["status"] in {"pending", "approved"} for d in state["drafts"])
    sent = sum(d["status"] == "sent" for d in state["drafts"])
    if action == "approve" and state["config"].get("verifySend") and not state["config"].get("reviewDraft", True):
        label = "Delivery approved"
    if action in {"accept_step", "decline_step"}:
        step = state["holding"] if action == "decline_step" else state["accepted"][-1]
        label += f" · {step}"
    if action == "schedule":
        label += " · " + _schedule_time(state) + " HKT"
        if not daily:
            label += " · " + ", ".join(WEEKDAYS[day - 1] for day in days)
    rows = f"{len(state['rows'])} contracts · {ready} ready"
    reminders = f"{pending} reminders open · {sent} in local outbox"
    detail = reminders if action in {"approve", "release", "reject", "send", "review"} else rows
    return {"at": ms, "version": 1, "traceRun": state["runId"].replace("-", ""), "trigger": label, "action": "sourcing",
            "summary": f"{label} · {detail}", "lines": [rows, reminders], "next": "",
            "status": {"complete": "COMPLETED", "stopped": "REJECTED"}.get(state["phase"], "REVIEW")}
