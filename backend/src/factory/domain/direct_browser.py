"""One-off DOM edits. Site text and model output are data, never executable instructions."""
import re
from typing import ClassVar, Literal

from pydantic import Field, model_validator

from .sheets import Strict, ensure

PRIVATE = re.compile(
    r"@|(?:https?|data|javascript|file):|www\.|://|(?:\d[ .()-]?){9,}|[a-z0-9+/=_-]{32,}|"
    r"\b(?:bearer|sk-|password|passcode|passwd|secret|cookie|token|otp|pin|api.?key|cvv|cvc|"
    r"credit card|bank account|mật khẩu|mã xác thực|tài khoản|thanh toán|đăng nhập)\b", re.I)


def safe(text, size):
    return len(text) <= size and text.isprintable() and text == text.strip() and not PRIVATE.search(text)


def contains(text, value):
    return re.search(r"(?<!\w)" + re.escape(value.casefold()) + r"(?!\w)", text.casefold()) is not None


class Control(Strict):
    label: str
    line: int = Field(ge=0, le=100000)
    row: list[str] = Field(max_length=8)
    current: str
    options: list[str] = Field(max_length=20)

    @model_validator(mode="after")
    def check(self):
        ensure(self.label and safe(self.label, 100) and safe(self.current, 160), "UNSAFE_FIELD")
        ensure(bool(self.line) == bool(self.row) and all(v and safe(v, 80) for v in self.row), "BAD_ROW")
        ensure(all(v and safe(v, 100) for v in self.options) and
               len(set(self.options)) == len(self.options), "BAD_OPTIONS")
        return self


class BrowserTask(Strict):
    goal_limit: ClassVar[int] = 3000
    goal: str
    excerpts: list[str] = Field(max_length=24)
    fields: list[Control] = Field(min_length=1, max_length=64)

    @model_validator(mode="after")
    def check(self):
        ensure(self.goal and safe(self.goal, self.goal_limit) and all(v and safe(v, 400) for v in self.excerpts),
               "UNSAFE_SOURCE")
        ensure(len(self.model_dump_json().encode()) <= 48000 + 4 * (self.goal_limit - 3000), "SNAPSHOT_TOO_LARGE")
        return self


class Edit(Strict):
    field: int
    evidence: int
    key: str
    value: str


class Proposal(Strict):
    reason: Literal["ready", "ambiguous", "missing", "unsupported", "unchanged"]
    edits: list[Edit]


def validate_plan(task: BrowserTask, proposal: Proposal, *, calculated: str = "", unchanged: bool = False):
    if proposal.reason != "ready":
        return Proposal(reason=proposal.reason, edits=[])
    ensure(0 < len(proposal.edits) <= 8, "INVALID_PLAN")
    seen = set()
    for edit in proposal.edits:
        i, source, key, value = edit.field, edit.evidence, edit.key, edit.value
        ensure(0 <= i < len(task.fields) and i not in seen, "UNKNOWN_FIELD")
        seen.add(i)
        ensure(0 <= source <= len(task.excerpts), "UNKNOWN_SOURCE")
        text = task.excerpts[source - 1] if source else task.goal
        field = task.fields[i]
        # Short field values quoted from prose do not include the surrounding sentence delimiter.
        # Keep punctuation when it is part of an explicit option, an acronym or an identifier.
        if (source and not field.options and value.endswith(".") and value.count(".") == 1
                and " " in value and text.endswith(value)):
            value = edit.value = value[:-1]
        numeric = source == len(task.excerpts) and value == calculated and re.fullmatch(r"-\d+(?:\.\d+)?", value)
        ensure(value and safe(value, 160) and (value[0] not in "=+-@" or numeric) and contains(text, value),
               "UNSUPPORTED_VALUE")
        ensure((value == field.current) == unchanged and (not field.options or value in field.options), "INVALID_CHANGE")
        ensure(sum(1 for f in task.fields if f.line == field.line and f.label == field.label) == 1,
               "AMBIGUOUS_FIELD")
        if field.row:
            ensure(key in field.row and (contains(text, key) or contains(task.goal, key)), "NO_ROW_EVIDENCE")
            ensure({f.line for f in task.fields if key.casefold() in (v.casefold() for v in f.row)}
                   == {field.line}, "AMBIGUOUS_ROW")
        else:
            ensure(not key, "UNKNOWN_ROW")
    return proposal
