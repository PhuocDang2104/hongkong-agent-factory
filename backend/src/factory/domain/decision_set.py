"""Resolve source-checked facts before planning or changing a workflow. No I/O."""
import re
from collections import defaultdict
from collections.abc import Sequence
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import ConfigDict, Field, ValidationInfo, field_validator, model_validator
from pydantic.alias_generators import to_camel

from .sheets import Strict
from .workflow import digest

Key = Annotated[str, Field(min_length=1, max_length=160)]
Identifier = Annotated[str, Field(pattern=r"^[A-Za-z0-9_.:-]{1,120}$")]
Digest = Annotated[str, Field(pattern=r"^[a-f0-9]{64}$")]
PARTITION = re.compile(r"([A-Za-z0-9_.:-]+)=[A-Za-z0-9_.:-]+")
MAX_CLAIMS = 64
MAX_REFS = 128
MAX_INTEGER = 10**18


class _Record(Strict):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, frozen=True)
    schema_version: Literal[1] = 1


class Scope(_Record):
    """Server-assigned target (project or thread) and session/rights fingerprint."""
    workspace: Key
    target: Key
    revision: int = Field(ge=0)
    authority: Key
    anchor: Identifier | Literal[""] = ""
    field: Identifier | Literal[""] = ""
    condition: Key = "*"

    def at(self, anchor: str, field: str, condition: str = "*") -> "Scope":
        return Scope(**(self.model_dump() | dict(anchor=anchor, field=field, condition=condition)))

    def covers(self, other: "Scope") -> bool:
        if self.anchor or self.field or self.condition != "*":
            return self == other
        return self.at(other.anchor, other.field, other.condition) == other


class EvidenceRef(_Record):
    source_id: Key
    kind: Literal["user", "file", "app"]
    version: Key
    location: Key
    digest: Digest
    # Only the session's source loader may attest to access, completeness and citation.
    verified: bool = False


class Claim(_Record):
    id: Identifier
    scope: Scope
    subject: Identifier | Literal[""] = ""
    op: Literal["set", "<", "<=", ">", ">="] = "set"
    domain: Literal["scalar", "integer", "decimal", "money"] = "scalar"
    value: bool | int | str | Decimal
    unit: Identifier | Literal[""] = ""
    currency: str = Field(default="", pattern=r"^([A-Z]{3})?$")
    order: int = Field(default=0, ge=0, le=65535)
    priority: int = Field(default=0, ge=0, le=100)
    evidence: list[EvidenceRef] = Field(max_length=MAX_REFS)
    supersedes: list[Identifier] = Field(default_factory=list, max_length=MAX_CLAIMS)

    @field_validator("value", mode="before")
    @classmethod
    def exact_value(cls, value, info: ValidationInfo):
        if info.data.get("domain") in ("decimal", "money"):
            # A Decimal is serialized as a string. Never round-trip it through a float.
            if isinstance(value, str) and len(value) <= 40:
                try:
                    value = Decimal(value)
                except ArithmeticError as exc:
                    raise ValueError("INVALID_DECIMAL") from exc
            if (not isinstance(value, Decimal) or not value.is_finite()
                    or value.adjusted() > 18 or value.as_tuple().exponent < -8):
                raise ValueError("INVALID_DECIMAL")
            return value.normalize() if value else Decimal(0)
        if type(value) is int and abs(value) <= MAX_INTEGER:
            return value
        if info.data.get("domain") == "scalar" and (
                type(value) is bool or isinstance(value, str) and 0 < len(value.strip()) <= 420):
            return value
        raise ValueError("INVALID_VALUE")

    @model_validator(mode="after")
    def typed(self):
        if not self.scope.anchor or not self.scope.field:
            raise ValueError("MISSING_TARGET")
        if (self.domain == "money") != bool(self.currency):
            raise ValueError("INVALID_CURRENCY")
        if self.domain == "scalar" and self.op != "set":
            raise ValueError("NUMERIC_DOMAIN_REQUIRED")
        if self.domain == "integer" and (self.op, self.value) in ((">", MAX_INTEGER), ("<", -MAX_INTEGER)):
            raise ValueError("EMPTY_INTEGER_RANGE")
        return self

    def parameter(self):
        return (self.scope, self.subject, self.domain, self.unit, self.currency, self.op,
                self.order, type(self.value))


class Resolution(_Record):
    conflict_id: Digest
    actor: Key
    base_revision: int = Field(ge=0)
    evidence_digest: Digest
    evidence: EvidenceRef
    choice: Identifier | None = None
    replacement: Claim | None = None

    @model_validator(mode="after")
    def one_answer(self):
        if (self.choice is None) == (self.replacement is None):
            raise ValueError("ONE_ANSWER_REQUIRED")
        return self


class Conflict(_Record):
    id: Digest
    reason: Literal["assignment", "bounds", "unit", "domain", "condition"]
    claims: list[Claim] = Field(min_length=2, max_length=MAX_CLAIMS)


class DecisionSet(_Record):
    resolved: list[Claim] = Field(max_length=MAX_CLAIMS)
    conflicts: list[Conflict] = Field(max_length=MAX_CLAIMS)
    missing: list[Key] = Field(max_length=2 * MAX_CLAIMS + 2)
    superseded: list[Claim] = Field(max_length=MAX_CLAIMS)
    evidence_digest: Digest
    decision_digest: Digest

    @property
    def ready(self) -> bool:
        return bool(self.resolved) and not self.conflicts and not self.missing


def _refs(refs):
    unique = {digest(ref.model_dump()): ref for ref in refs}
    return [unique[k] for k in sorted(unique)]


def _wire(records):
    return [record.model_dump(mode="json", by_alias=True) for record in records]


def _merge(claims):
    """Deduplicate equivalent facts. Preserve every distinct evidence location."""
    merged = {}
    for item in sorted(claims, key=lambda c: c.id):
        if item.domain == "integer" and item.op in ("<", ">"):
            step = 1 if item.op == ">" else -1
            item = item.model_copy(update={"value": item.value + step, "op": item.op + "="})
        key = (item.parameter(), item.value)
        if base := merged.get(key):
            item = base.model_copy(update={"evidence": [*base.evidence, *item.evidence],
                                           "priority": max(base.priority, item.priority)})
        merged[key] = item
    return [c.model_copy(update={"evidence": _refs(c.evidence)}) for c in merged.values()]


def _groups(items):
    """Different equality values on a single partition key prove disjointness."""
    groups = defaultdict(list)
    for claim in items:
        groups[claim.scope.condition].append(claim)
    partitions = [PARTITION.fullmatch(condition) for condition in groups]
    if len(groups) > 1 and (not all(partitions) or len({match[1] for match in partitions}) != 1):
        return [items]
    return groups.values()


def _conflict(items):
    if len({c.scope.condition for c in items}) > 1:
        return "condition"
    if len({(c.unit, c.currency) for c in items}) > 1:
        return "unit"
    if len({(c.domain, type(c.value)) for c in items}) > 1:
        return "domain"
    if any(c.op == "set" for c in items):
        return "assignment" if len(items) > 1 else None
    lower = [(c.value, c.op == ">") for c in items if c.op.startswith(">")]
    upper = [(c.value, c.op == "<=") for c in items if c.op.startswith("<")]
    if lower and upper:
        low, open_low = max(lower)
        high, closed_high = min(upper)
        if low > high or (low == high and (open_low or not closed_high)):
            return "bounds"
    return None


def _correct(conflict, answer, root, evidence_digest, ids):
    if (not answer or answer.actor != root.authority or answer.base_revision != root.revision
            or answer.evidence_digest != evidence_digest or not answer.evidence.verified
            or answer.evidence.kind != "user" or conflict.reason == "condition"):
        return None
    if answer.replacement:
        chosen = answer.replacement
        if (chosen.id in ids or chosen.evidence != [answer.evidence] or chosen.supersedes
                or any(c.parameter() != chosen.parameter() for c in conflict.claims)):
            return None
    else:
        chosen = next((c for c in conflict.claims if c.id == answer.choice), None)
        if not chosen:
            return None
    return chosen.model_copy(update={
        "supersedes": [c.id for c in conflict.claims if c.id != chosen.id],
        "evidence": _refs([*chosen.evidence, answer.evidence]),
    })


def resolve_claims(scope: Scope, claims: Sequence[Claim], resolutions: Sequence[Resolution] = (),
                   *, missing: Sequence[str] = ()) -> DecisionSet:
    """Recompute from live citations. Only explicit, scoped user confirmations supersede facts."""
    if (len(claims) > MAX_CLAIMS or len(resolutions) > MAX_CLAIMS or len(missing) > MAX_CLAIMS
            or sum(len(c.evidence) for c in claims) + len(resolutions) > MAX_REFS):
        raise ValueError("DECISION_LIMIT")
    ids = {c.id for c in claims}
    replacements = [r.replacement.id for r in resolutions if r.replacement]
    answers = {a.conflict_id: a for a in resolutions}
    if (len(ids) != len(claims) or len(answers) != len(resolutions)
            or len(set(replacements)) != len(replacements)):
        raise ValueError("DUPLICATE_DECISION")
    groups = defaultdict(list)
    gaps = set(missing)
    sources = _refs(ref for c in claims for ref in c.evidence)
    versions = defaultdict(set)
    for ref in [*sources, *(answer.evidence for answer in resolutions)]:
        versions[ref.kind, ref.source_id].add((ref.version, ref.digest))
    if any(len(entries) > 1 for entries in versions.values()):
        gaps.add("source_version")
    for c in claims:
        if (not scope.covers(c.scope) or c.supersedes or not c.evidence
                or not all(ref.verified for ref in c.evidence)
                or c.scope.field in ("goal", "approval") and not any(r.kind == "user" for r in c.evidence)):
            gaps.add(c.id)
        else:
            groups[c.scope.anchor, c.scope.field, c.subject].append(c)
    evidence_digest = digest([scope.model_dump(by_alias=True), _wire(sources), sorted(gaps)])
    resolved, conflicts, superseded = [], [], []
    for group in groups.values():
        for items in _groups(_merge(group)):
            reason = _conflict(items)
            if not reason:
                resolved.extend(items)
                continue
            conflict = Conflict(id=digest(_wire(items)), reason=reason, claims=items)
            choice = _correct(conflict, answers.pop(conflict.id, None), scope, evidence_digest, ids)
            if choice:
                resolved.append(choice)
                superseded.extend(c for c in items if c.id != choice.id)
            else:
                conflicts.append(conflict)
    if answers:
        gaps.add("stale_resolution")
    resolved.sort(key=lambda c: (c.order, c.id))
    conflicts.sort(key=lambda f: (-max(c.priority for c in f.claims), f.id))
    superseded.sort(key=lambda c: c.id)
    payload = dict(schemaVersion=1, resolved=_wire(resolved), conflicts=_wire(conflicts),
                   superseded=_wire(superseded), missing=sorted(gaps), evidenceDigest=evidence_digest)
    return DecisionSet(**payload, decision_digest=digest(payload))
