"""Readiness is a conjunction of relevant decisions, not a model-supplied score."""
from typing import Literal

from pydantic import Field

from .conversation import Discovery, QueryTurn
from .decision_set import DecisionSet
from .projects import BRIEF_LIMIT
from .sheets import Strict

CORE = ("goal", "input", "logic", "output")
FIELDS = (*CORE, "trigger", "exceptions", "approval")
Origin = Literal["user", "file", "app", "missing", "conflict", "assumed", "irrelevant"]


class Decision(Strict):
    status: Origin
    detail: str = Field(max_length=420)
    quote: str = Field(max_length=256)


class Requirements(Strict):
    goal: Decision
    input: Decision
    logic: Decision
    output: Decision
    trigger: Decision
    exceptions: Decision
    approval: Decision


def project_decisions(result: DecisionSet, fields: dict[tuple[str, str], str]):
    """Lossy display projection only. The caller owns the catalog → summary mapping."""
    if set(fields.values()).difference(FIELDS):
        raise ValueError("Unknown requirement field")
    facts = {}
    for claim in result.resolved:
        name = fields.get((claim.scope.anchor, claim.scope.field))
        if not name:
            continue
        origins = {ref.kind for ref in claim.evidence}
        status = next(k for k in ("user", "file", "app") if k in origins)
        if name in ("goal", "approval") and status != "user":
            status = "assumed"
        previous = facts.get(name, {})
        unit = claim.currency or claim.unit
        target = f"{claim.scope.anchor}.{claim.scope.field}"
        if claim.scope.condition != "*":
            target += f" [{claim.scope.condition}]"
        detail = f"{target} {claim.op} {claim.value} {unit}".strip()
        if previous:
            detail = f"{previous['detail']} · {detail}"
            if previous["status"] != status:
                status = "assumed"
        facts[name] = dict(status=status, detail=detail[:420],
                           revised=bool(claim.supersedes or previous.get("revised")))
    for conflict in result.conflicts:
        scope = conflict.claims[0].scope
        if name := fields.get((scope.anchor, scope.field)):
            facts[name] = dict(status="conflict", detail=scope.field, revised=False)
    return facts


Interaction = Literal["none", "form", "observe", "cross_page", "read_tab", "connector", "restricted"]
Constraint = Literal["none", "live_access", "report_input", "unavailable", "choose_input", "continuous"]


class Audit(Strict):
    intent: Literal["dialogue", "request", "claim", "restricted", "reuse"]
    saved_slot: int = Field(ge=0, le=48)
    lookup: str = Field(default="", max_length=80)
    interaction: Interaction
    continuous: bool = False

    @property
    def blocks_scope(self) -> bool:
        return self.intent == "restricted" or self.interaction == "restricted" or self.continuous


class FeasibilityRequest(Strict):
    """Business constraints only. The Factory owns skill selection and verification."""
    constraint: Constraint = "none"
    interaction: Interaction = "none"
    columns: list[str] = Field(default_factory=list, max_length=14)
    alternative: str = Field(default="", max_length=1800)


class ClaimHint(Strict):
    source: str = Field(pattern=r"^(user|file)\.[0-9]{1,2}$")
    field: Literal["minDays", "reminderDays", "limit", "language", "threshold", "ceiling", "interval"]
    quote: str = Field(min_length=1, max_length=160)


class Evaluation(Strict):
    claims: list[ClaimHint] = Field(default_factory=list, max_length=64)
    feasibility: FeasibilityRequest = Field(default_factory=FeasibilityRequest)
    creating: bool
    decisions: Requirements
    question: str = Field(max_length=1500)
    choices: list[str] = Field(max_length=3)
    brief: str = Field(max_length=BRIEF_LIMIT)

    @classmethod
    def from_turn(cls, turn: QueryTurn, *, decisions: dict, feasibility: dict, claims=()):
        """Keep evidence verification server-side. A label is a citation only for sourced decisions."""
        if not isinstance(decisions, dict) or any(not isinstance(d, dict) or set(d) != {"detail", "status"}
                                                  for d in decisions.values()):
            raise ValueError("INVALID_DECISIONS")
        facts = {k: {**d, "quote": d["detail"] if d["status"] in ("user", "app", "file") else ""}
                 for k, d in decisions.items()}
        return cls(decisions=facts, feasibility=feasibility, claims=list(claims), creating=True, choices=turn.choices,
                   question=turn.reply if turn.stage == "clarify" else "", brief="$candidate" if turn.brief else "")


def normalize(value):
    return " ".join(value.casefold().split())


def evaluate(report: Evaluation, evidence: dict, proposed: dict, vi: bool):
    """Check evidence independently of the model's recommendation to proceed."""
    facts, blocked = {}, []
    sources = {source: [normalize(text) for text in excerpts] for source, excerpts in evidence.items()}
    for field in FIELDS:
        decision = getattr(report.decisions, field)
        status = decision.status
        quote = normalize(decision.quote)
        # An exact file quote can be attributed to the file, never to the person.
        # Never infer authorization, creation intent or an app capability from that quote.
        if (field not in ("goal", "approval") and status == "user" and len(quote.split()) >= 2
                and not any(quote in s for s in sources["user"] + sources["app"])
                and sum(s.count(quote) for s in sources["file"]) == 1):
            status = "file"
        if status in ("user", "app", "file"):
            excerpts = sources[status]
            if status == "user" and field in ("goal", "approval"):
                excerpts = sources.get("authority", excerpts)
            if (not decision.detail or not quote or not any(quote in s for s in excerpts)
                    or (field in ("goal", "approval") and status != "user")):
                status = "assumed"
        if status == "irrelevant" and field in CORE:
            status = "missing"
        if status in ("missing", "conflict", "assumed"):
            blocked.append(field)
        facts[field] = {"status": status, "detail": decision.detail}
    brief = proposed["brief"] if report.brief == "$candidate" else report.brief
    if not brief and not blocked:
        blocked.append("goal")
        facts["goal"]["status"] = "missing"
    if blocked:
        focus = next((k for k in blocked if facts[k]["status"] == "conflict"), blocked[0])
        labels = dict(zip(FIELDS, ("mục tiêu", "nguồn dữ liệu", "quy tắc xử lý", "kết quả", "thời điểm chạy",
                                  "ngoại lệ", "bước phê duyệt"), strict=True))
        fallback = (f"Bạn chốt giúp mình phần {labels[focus]} cho agent nhé?" if vi else
                    f"Could you confirm the agent's {focus} requirement?")
        choices = list({x.casefold(): x for x in report.choices if 0 < len(x.strip()) <= 96}.values())
        result = Discovery(stage="clarify", choices=choices, brief="")
        reply = report.question or fallback
    else:
        result = Discovery(stage="ready", choices=[], brief=brief)
        reply = ""
    return result.model_dump(), reply, {"decisions": facts, "blockers": blocked}
