from enum import StrEnum


class Event(StrEnum):
    RECEIVED = "case.received"
    CHECK = "check.started"
    HANDOFF = "handoff.created"
    PENDING = "approval.requested"
    CHANGED = "case.changed"
    BLOCKED = "action.blocked"
    TASK = "task.created"
    RECEIPT = "receipt.created"
    SKIP = "case.skipped"
