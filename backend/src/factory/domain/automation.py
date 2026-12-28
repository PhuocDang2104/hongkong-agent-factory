"""Factory contracts for a reviewed, reusable task spanning data and browser operations.

The model describes the desired effects. This module owns the executable vocabulary, the
shape of the graph, preconditions for each node, exact data provenance and limits.
"""
import re
from typing import Annotated, Literal

from pydantic import Field, model_validator

from .direct_browser import BrowserTask, Control, Edit, contains, safe
from .projects import BRIEF_LIMIT, Fingerprint
from .sheets import ARITHMETIC, Strict, column_name, ensure, number
from .workflow import digest

Key = Annotated[str, Field(pattern=r"^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$")]
Label = Annotated[str, Field(min_length=1, max_length=100)]
FEEDS = ("rest", "sheets", "excel")
VERSION = "factory.assisted.v1"
MAX_ACTIONS = 16
MAX_SECONDS = 480
PRIVATE_CONTROL = re.compile(
    r"\b(?:payment|billing|pay|buy|charge|transfer|submit|send|publish|approve|purchase|confirm|"
    r"sign.?in|log.?in|password|credentials|banking|unsubscribe|reset|delete|remove|download|"
    r"gửi|xóa|xoá|đặt hàng|mua ngay|đăng nhập|phê duyệt|thanh toán|chuyển tiền|xác nhận)\b", re.I)


def usable(text, length=100):
    return safe(text, length) and not PRIVATE_CONTROL.search(text)


class RecordingSkill(Strict):
    """Published by explicit opt-in. No recorded values, URL, locator or executable content."""
    fingerprint: Fingerprint
    purpose: Label
    feed: Literal["fixed", "rest", "sheets", "excel", "factory"]
    schema_id: Fingerprint
    columns: list[Label] = Field(max_length=40)
    actions: list[Literal["fill", "check", "select", "click", "preview"]] = Field(min_length=1, max_length=40)

    @model_validator(mode="after")
    def validate_skill(self):
        ensure(usable(self.purpose) and all(usable(c) for c in self.columns), "PRIVATE_SKILL")
        ensure((self.feed == "fixed") == (not self.columns), "INVALID_BINDINGS")
        ensure(len(self.columns) <= len(self.actions), "INVALID_BINDINGS")
        return self


class Device(Strict):
    protocol: Literal[0, 2] = 0
    recordings: list[RecordingSkill] = Field(default_factory=list, max_length=12)

    @model_validator(mode="after")
    def validate_device(self):
        ensure(not self.recordings or self.protocol == 2, "UPGRADE_REQUIRED")
        ensure(len({s.fingerprint for s in self.recordings}) == len(self.recordings), "DUPLICATE_RECORDING")
        return self


class Blueprint(Strict):
    """One lookup and optional transform per item. No DOM selectors, code or write endpoints."""
    title: str
    read_tab: bool
    source_view: str
    target_view: str
    feed: str
    match: str
    position: int
    columns: list[str]
    left: str
    operator: Literal["", "+", "-", "*", "/"]
    right: str
    result: str
    approved: int
    destination: Literal["report", "form", "recording"]
    recording: int


class Binding(Strict):
    plan: Blueprint
    schema_id: str
    recording: RecordingSkill | None
    approved: dict | None
    nodes: list[str]

    def fingerprint(self, goal, language):
        return digest([VERSION, goal, language, self.model_dump()])

    @property
    def tabs(self):
        return (["source"] if self.plan.read_tab else []) + (
            ["target"] if self.plan.destination != "report" else [])


class ReviewedTask(BrowserTask):
    goal_limit = BRIEF_LIMIT


class Decision(Strict):
    action: Literal["reveal", "down", "up", "wait", "read", "edit", "unchanged", "ambiguous", "missing", "teach"]
    control: int
    evidence: list[int]
    quantity: str
    edits: list[Edit]


class Observation(Strict):
    pane: Literal["source", "target"]
    group: str = Field(default="", max_length=80)
    excerpts: list[str] = Field(max_length=24)
    fields: list[Control] = Field(max_length=64)
    controls: list[Label] = Field(max_length=24)
    up: bool
    down: bool

    @model_validator(mode="after")
    def sanitized(self):
        ensure(not self.group or (self.pane == "target" and self.fields and usable(self.group, 80)), "UNSAFE_GROUP")
        ensure(all(usable(text) for text in self.controls), "UNSAFE_CONTROLS")
        ensure(all(text and safe(text, 400) for text in self.excerpts), "UNSAFE_DATA")
        ensure(all(usable(f.label) for f in self.fields), "UNSAFE_FIELDS")
        ensure(self.pane == "target" or not self.fields, "UNEXPECTED_FIELDS")
        ensure(len(self.model_dump_json().encode()) <= 48_000, "PAGE_TOO_LARGE")
        return self


class AgentRef(Strict):
    id: Key
    digest: Fingerprint


class Begin(AgentRef):
    request: Key
    device: Device = Field(default_factory=Device)
    lookup: str = Field(default="", max_length=80)

    @model_validator(mode="after")
    def validate_key(self):
        ensure(safe(self.lookup, 80), "INVALID_LOOKUP")
        return self


class RunEvent(Strict):
    run: Key
    seq: int = Field(ge=0, le=50)
    action: Literal["observe", "approve", "complete", "cancel", "fail"]
    authorization: Literal["", "session", "manual"] = ""
    view: Observation | None = None
    mapping: Fingerprint | None = None
    done: int = Field(default=0, ge=0, le=40)
    reason: Literal["", "stale", "expired", "restricted", "unsupported", "interrupted", "changed", "lost", "ambiguous"] = ""

    @model_validator(mode="after")
    def validate_action(self):
        ensure((self.action == "observe") == bool(self.view), "BAD_OBSERVATION")
        ensure(not self.mapping or self.view and self.view.pane == "target", "BAD_MAPPING")
        ensure(not self.authorization or self.action == "approve", "BAD_AUTHORIZATION")
        ensure(not self.done or self.action in {"complete", "fail"}, "BAD_COUNT")
        return self


def select_slot(items, index):
    ensure(1 <= index <= len(items), "UNAVAILABLE_SKILL")
    return items[index - 1]


def compile_workflow(plan: Blueprint, device: Device, columns: dict, schema: str, approved: list, skills: dict):
    """Compile and pin only the inputs actually used. Reorderings of a library cannot retarget a run."""
    p = plan
    ensure(p.title and usable(p.title, 80) and all(usable(v, 100) for v in (p.source_view, p.target_view)),
           "PRIVATE_DESCRIPTION")
    ensure(not p.source_view or p.read_tab, "UNUSED_SOURCE")
    ensure(not p.target_view or p.destination != "report", "UNUSED_TARGET")
    ensure(p.read_tab or p.destination != "report" or p.feed, "EMPTY_PLAN")
    if p.read_tab or p.destination != "report":
        ensure(device.protocol == 2, "NEEDS_EXTENSION")
    nodes = ["browser.observe"] if p.read_tab else ["request"]
    recorded = None
    derived = None
    if p.destination == "recording":
        recorded = select_slot(device.recordings, p.recording)
        ensure("click" not in recorded.actions, "UNKNOWN_BUTTON_EFFECT")
        ensure(recorded.feed == (p.feed or "fixed"), "WRONG_RECORDING_SOURCE")
        ensure(not p.feed or schema == recorded.schema_id, "RECORDING_SOURCE_CHANGED")
        ensure(set(recorded.columns) <= columns.keys() and not p.operator and not p.approved, "RECORDING_BINDINGS")
    else:
        ensure(not p.recording, "UNUSED_RECORDING")
    if p.feed:
        ensure(bool(columns and schema), "UNAVAILABLE_SOURCE")
        ensure((p.match in columns and not p.position) or (not p.match and 1 <= p.position <= 50),
               "UNIQUE_MATCH_REQUIRED")
        nodes.extend(["connector." + p.feed if p.feed in FEEDS else "factory.result" if p.feed == "factory"
                      else "table.read", "lookup" if p.match else "take"])
    else:
        ensure(not p.match and not p.position and not p.columns and not p.approved and not p.operator, "NO_SOURCE")
    fields = dict(columns)
    if p.approved:
        derived = select_slot(approved, p.approved)
        ensure(derived["source"] == p.feed and set(derived["inputs"]) <= fields.keys(), "SKILL_SOURCE_CHANGED")
        column_name(derived["output"], fields)
        fields[derived["output"]] = derived["kind"]
        nodes.append("sheet.derive")
    if p.operator:
        ensure("compute" in skills and p.operator in ARITHMETIC and p.left != p.right, "INVALID_OPERATION")
        for side in (p.left, p.right):
            ensure((side == "$number" and p.read_tab) or fields.get(side) == "number",
                   'Use "$number" for a value from the source page or an exact numeric feed field')
        column_name(p.result, fields)
        fields[p.result] = "number"
        nodes.append("sheet.compute")
    else:
        ensure(not any((p.left, p.right, p.result)), "UNUSED_CALCULATION")
    ensure(len(p.columns) <= 14 and len(set(p.columns)) == len(p.columns)
           and set(p.columns) <= fields.keys(), "INVALID_PROJECTION")
    if p.feed and not recorded:
        ensure(p.columns and (not p.operator or p.result in p.columns), "PROJECTION_REQUIRED")
        ensure(not derived or derived["output"] in p.columns or derived["output"] in (p.left, p.right),
               "UNUSED_DERIVATION")
    if p.destination == "report":
        nodes.append("report")
    else:
        nodes += ["browser.bind" if recorded else "browser.inspect", "hitl",
                  "browser.recorded" if recorded else "browser.edit", "browser.verify"]
    return Binding(plan=p, schema_id=schema, recording=recorded, approved=derived, nodes=nodes)


def match_row(plan: Blueprint, rows, evidence: str, lookup=""):
    if plan.position:
        ensure(1 <= plan.position <= len(rows) and not lookup, "MISSING_ROW")
        return plan.position - 1
    matches = []
    for i, row in enumerate(rows):
        key = row.get(plan.match)
        if key is None or not str(key).strip():
            continue
        v = str(key).strip()
        matched = v.casefold() == lookup.casefold() if lookup else contains(evidence, v)
        if matched:
            matches.append(i)
    ensure(matches, "MISSING_ROW")
    ensure(len(matches) == 1, "AMBIGUOUS_ROW")
    return matches[0]


def current_goal(plan: Blueprint, rows, goal: str, lookup: str):
    """Bind an explicit rerun input for the observer only. Never rewrite the saved task.

    A single ID in the original request can conflict with the new row. Don't replace
    bare numbers, substrings, repeated literals or the user's other instructions.
    The caller must first resolve the new lookup against the pinned source.
    """
    if not lookup or not plan.match or plan.read_tab:
        return goal
    keys = {str(r[plan.match]).strip() for r in rows if r.get(plan.match) is not None}
    original = [k for k in keys if k and contains(goal, k)]
    if len(original) != 1 or original[0].isnumeric() or not re.fullmatch(r"[\w.-]+", original[0]):
        return goal
    pattern = re.compile(r"(?<!\w)" + re.escape(original[0]) + r"(?!\w)", re.I)
    if len(pattern.findall(goal)) != 1:
        return goal
    return pattern.sub(lambda _: lookup, goal)


def projection(plan: Blueprint, row: dict, evidence: str, quantity: str):
    out = dict(row)
    if plan.operator:
        if "$number" in (plan.left, plan.right):
            ensure(quantity and contains(evidence, quantity), "MISSING_OPERAND")
            out["$number"] = number(quantity)
        a, b = number(out.get(plan.left)), number(out.get(plan.right))
        ensure(plan.operator != "/" or b != 0, "DIVISION_BY_ZERO")
        out[plan.result] = number(ARITHMETIC[plan.operator](a, b))
    ensure(all(out.get(k) is not None and str(out[k]).strip() for k in plan.columns), "MISSING_VALUE")
    return {k: out[k] for k in plan.columns}
