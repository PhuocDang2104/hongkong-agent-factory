"""Bind ephemeral intake decisions to their exact sources. Never retain document bodies."""
from dataclasses import dataclass
import re

from factory.domain.decision_set import Claim, DecisionSet, Resolution, Scope, resolve_claims
from factory.domain.projects import BRIEF_LIMIT
from factory.domain.workflow import digest
from factory.sovereign.recorder import Conflict
from .edit_capabilities import CATALOG_VERSION, ParameterSpec
from .intake_claims import ABOVE, LABELS, NUMBER, UNITS, Source, collect, extract, fold, number_value, sources, unit_key
from .skill_registry import TRACKER_PARAMETERS


def environment(body, catalog):
    """Recomputed at preview and build. Browser hints describe capabilities, never grant rights."""
    return digest([CATALOG_VERSION, catalog, body.device.model_dump(), body.input_reports,
                   [item.model_dump() for item in getattr(body, "recipes", [])]])


def bind_assessment(identity, inputs, evidence, facts):
    return digest([*identity, inputs, evidence, facts])


@dataclass(frozen=True)
class Intake:
    scope: Scope
    history: tuple[str, ...]
    claims: tuple[Claim, ...]
    answers: tuple[Resolution, ...]
    decisions: DecisionSet

    @property
    def proof(self):
        return digest([self.history, self.decisions.evidence_digest, self.decisions.decision_digest])


def display(value):
    return format(value, "f") if hasattr(value, "as_tuple") else str(value)


def label(claim, vi):
    if claim.unit == "language":
        return ("tiếng Anh" if vi else "English") if claim.value == "en" else ("tiếng Việt" if vi else "Vietnamese")
    unit = claim.currency or UNITS[claim.unit][1 if vi else 2]
    return f"{display(claim.value)} {unit}".strip()


def summary(claim, vi):
    field = LABELS[claim.scope.field][0 if vi else 1]
    if claim.scope.condition != "*":
        field += f" ({claim.scope.condition})"
    return f"{field} · {label(claim, vi)}"


def question(intake, inputs, vi):
    decisions = intake.decisions
    if decisions.missing:
        field = "input"
        reply = ("Mình chưa đọc được đầy đủ các quy tắc. Bạn gửi lại phần còn thiếu hoặc dán quy tắc cần dùng nhé?"
                 if vi else "The source rules are incomplete. Could you reattach the missing part or paste the rule?")
        return field, reply, [], None
    conflict = decisions.conflicts[0]
    scope = conflict.claims[0].scope
    field = "trigger" if scope.anchor == "trigger" else "logic"
    name = LABELS[scope.field][0 if vi else 1]
    lookup = {s.key: s for s in inputs}
    options = []
    for claim in conflict.claims:
        ref = claim.evidence[0]
        start, end = map(int, ref.location.split(":"))
        options.append({"label": label(claim, vi), "source": ref.kind, "sourceId": ref.source_id,
                        "quote": lookup[ref.source_id].text[start:end][:64]})
    labels = {"user": "Tin nhắn" if vi else "Chat", "file": "Tệp" if vi else "File"}
    shown = " · ".join(f'{labels[o["source"]]} “{o["quote"]}”' for o in options[:3])
    ambiguous = conflict.reason == "condition"
    if ambiguous:
        reply = ("Các quy tắc có thể áp dụng cho cùng một nhóm. Bạn làm rõ phạm vi từng nhóm nhé?"
                 if vi else "These rules may cover the same group. Which group does each rule apply to?")
    else:
        reply = (f"{name} đang khác nhau. {shown}. Bạn chọn mốc nào hay muốn nhập giá trị khác?" if vi else
                 f"{name} differs across sources. {shown}. Which value should I use? You can enter another value.")
    actions = [] if ambiguous else [o["label"] for o in options[:2]]
    actions.append("Hủy" if vi else "Cancel")
    return field, reply, actions, dict(schemaVersion=1, conflictId=conflict.id,
                                       evidenceDigest=decisions.evidence_digest, field=scope.field,
                                       anchor=scope.anchor, options=options)


def choose(conflict, source, vi):
    """Only an answer addressed to the pending question can select a value or supply a replacement."""
    if conflict.reason == "condition":
        return
    reply = fold(source.text).strip().rstrip(".!")
    reply = re.sub(r"^(?:use|choose|select|chon|lay|dung|chot)(?: the)?\s+", "", reply)
    for claim in conflict.claims:
        if reply == fold(label(claim, vi)):
            return {"choice": claim.id}
    match = NUMBER.fullmatch(reply)
    if not match:
        return
    chosen = conflict.claims[0]
    if chosen.domain == "scalar" or any(c.parameter() != chosen.parameter() for c in conflict.claims):
        return
    if match["unit"] and (unit_key(match["unit"]) != chosen.unit
                          or chosen.currency and match["unit"].upper() != chosen.currency):
        return
    domain, value = number_value(match["value"], chosen.scope.field, chosen.unit, "")
    if domain != chosen.domain:
        return
    if chosen.scope.field in TRACKER_PARAMETERS:
        schema = ParameterSpec(chosen.scope.field, *TRACKER_PARAMETERS[chosen.scope.field]).schema
        if not schema["minimum"] <= value <= schema["maximum"]:
            return
    for claim in conflict.claims:
        if value == claim.value:
            return {"choice": claim.id}
    ref = source.cite(0, len(source.text))
    data = chosen.model_dump() | {"id": digest(ref.model_dump()), "evidence": [ref], "value": value}
    return {"replacement": Claim.model_validate(data)}


class DecisionCheck:
    """One request's masked input registry. Only the immutable Intake may enter the session cache."""

    def __init__(self, session, body, data, catalog, previous, references, profile, approvals):
        self.profile, self.approvals = profile, approvals
        self.vi = body.locale == "vi"
        self.inputs = list(sources(data))
        self.history = tuple(s.checksum for s in self.inputs if s.kind == "user")
        self.latest = self.inputs[len(self.history) - 1]
        self.scope = Scope(workspace="pip", target=body.thread or "current",
                           revision=int(digest([references, catalog.get("revision")])[:12], 16),
                           authority=digest([str(session), references]))
        self.resume = None
        self.cancel = False
        if body.decision_version and data.get("references"):
            data["decision_sources"] = [s.key for s in self.inputs if not s.table]
        if previous and previous.scope == self.scope and previous.history == self.history[:-1]:
            self.resume = previous
        pending = self.resume and self.resume.decisions.conflicts
        if body.resolution and (not pending or pending[0].id != body.resolution.conflictId
                                or self.resume.decisions.evidence_digest != body.resolution.evidenceDigest):
            raise Conflict
        self.answer = None
        if pending:
            self.cancel = fold(self.latest.text).strip().rstrip(".!") in ("cancel", "huy")
            self.answer = choose(pending[0], self.latest, self.vi)
            if self.answer:
                agreed = self.resolve()
                data["confirmed_parameters"] = [summary(c, self.vi) for c in agreed.decisions.resolved]
        elif self.resume and self.resume.answers:
            data["confirmed_parameters"] = [summary(c, self.vi) for c in self.resume.decisions.resolved]

    def resolve(self, proposals=()):
        if self.answer:
            prior = self.resume
            focus = prior.decisions.conflicts[0]
            answer = Resolution(conflict_id=focus.id, actor=self.scope.authority,
                                base_revision=self.scope.revision, evidence_digest=prior.decisions.evidence_digest,
                                evidence=self.latest.cite(0, len(self.latest.text)), **self.answer)
            answers = (*prior.answers, answer)
            decisions = resolve_claims(self.scope, prior.claims, answers, missing=prior.decisions.missing)
            return Intake(self.scope, self.history, prior.claims, answers, decisions)
        # A prior answer is a confirmation of its precise parameter, never an unscoped
        # assignment inferred a second time from a later turn's history.
        prior = self.resume
        answers_by_id = {r.conflict_id: r for r in prior.answers} if prior else {}
        answered = {r.evidence.source_id for r in answers_by_id.values()}
        if prior:
            answered.difference_update(ref.source_id for c in prior.claims for ref in c.evidence)
        inputs = [s for s in self.inputs if s.key not in answered]
        spans, missing = collect(self.scope, inputs, [p for p in proposals if p.source not in answered])
        claims = tuple(s.claim for s in spans)
        base = resolve_claims(self.scope, claims, missing=missing)
        answers = []
        for conflict in base.conflicts:
            ids = {c.id for c in conflict.claims}
            overrides = [s.claim for s in spans if s.correction and s.claim.id in ids]
            if conflict.id in answers_by_id and base.evidence_digest == prior.decisions.evidence_digest:
                answers.append(answers_by_id[conflict.id])
            elif len(overrides) == 1:
                chosen = overrides[0]
                answers.append(Resolution(conflict_id=conflict.id, actor=self.scope.authority,
                                          base_revision=self.scope.revision, evidence_digest=base.evidence_digest,
                                          evidence=chosen.evidence[0], choice=chosen.id))
        if answers:
            base = resolve_claims(self.scope, claims, answers, missing=missing)
        return Intake(self.scope, self.history, claims, tuple(answers), base)

    def project(self, intake, facts, discovery):
        """Return a localized blocker, or bind the user's accepted values to the checked brief."""
        decisions = intake.decisions
        if decisions.conflicts or decisions.missing:
            field, reply, choices, conflict = question(intake, self.inputs, self.vi)
            if conflict:
                facts["conflict"] = conflict
            facts["decisions"][field] = {"status": "conflict" if conflict else "missing", "detail": reply[:420]}
            if field not in facts["blockers"]:
                facts["blockers"].insert(0, field)
            return reply, choices
        revised = [c for c in decisions.resolved if c.supersedes]
        if not revised:
            return
        for key in ("logic", "trigger"):
            selected = [c for c in revised if (c.scope.anchor == "trigger") == (key == "trigger")]
            if selected and key not in facts["blockers"]:
                facts["decisions"][key] = {"status": "user", "detail": " · ".join(
                    summary(c, self.vi) for c in selected)[:420], "revised": True}
        if discovery["stage"] != "ready":
            return
        text = discovery["brief"]
        if self.answer and text == self.latest.text:
            text = self.inputs[0].text
        changes, present = [], set()
        for span in extract(self.scope, Source("user", "brief", text, digest(text))):
            for chosen in revised:
                if span.claim.scope == chosen.scope and span.claim.subject == chosen.subject:
                    present.add(chosen.id)
                    if (span.claim.value, span.claim.unit, span.claim.currency) != (
                            chosen.value, chosen.unit, chosen.currency):
                        start, value = span.start, label(chosen, self.vi)
                        if span.claim.domain == "integer" and (op := ABOVE.search(fold(text[:start]))):
                            start, value = op.start(), ("từ " if self.vi else "from ") + value
                        changes.append((start, span.end, value))
        for start, end, value in reversed(changes):
            text = text[:start] + value + text[end:]
        for chosen in revised:
            if chosen.id not in present:
                text += "\n" + summary(chosen, self.vi)
        if len(text) > BRIEF_LIMIT:
            facts["blockers"].append("logic")
            return ("Bạn rút gọn yêu cầu để giữ đủ các quy tắc nhé?" if self.vi else
                    "Could you shorten the brief so it can include the agreed rules?"), []
        discovery["brief"] = text
