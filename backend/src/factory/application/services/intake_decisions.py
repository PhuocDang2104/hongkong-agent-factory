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
    # Only a previously verified user citation, never an attachment or an approval.
    goal_quote: str = ""

    @property
    def proof(self):
        return digest([self.history, self.decisions.evidence_digest, self.decisions.decision_digest, self.goal_quote])


def display(value):
    return format(value, "f") if hasattr(value, "as_tuple") else str(value)


def label(claim, vi):
    if claim.unit == "language":
        return ("tiếng Anh" if vi else "English") if claim.value == "en" else ("tiếng Việt" if vi else "Vietnamese")
    unit = claim.currency or UNITS[claim.unit][1 if vi else 2]
    op = "" if claim.op == "set" else f"{claim.op} "
    return f"{op}{display(claim.value)} {unit}".strip()


def summary(claim, vi):
    field = LABELS[claim.scope.field][0 if vi else 1]
    if claim.scope.field == "minDays" and claim.op == "set":
        field = "Thời gian chờ tối thiểu" if vi else "Minimum waiting time"
    if claim.scope.condition != "*":
        field += f" ({claim.scope.condition})"
    return f"{field} · {label(claim, vi)}"


def comparable(claim):
    """Compare the wording with the decision resolver's normalized integer bounds."""
    op, value = claim.op, claim.value
    if claim.domain == "integer" and op in ("<", ">"):
        value += 1 if op == ">" else -1
        op += "="
    if claim.scope.field == "minDays" and op == "set":
        op = ">="
    return op, value, claim.unit, claim.currency


def question(intake, inputs, vi):
    decisions = intake.decisions
    # A model can misquote an otherwise complete source. Resolve independently
    # grounded conflicts first, retaining every gap for the next assessment.
    # An unreadable source or an invalid value still takes precedence.
    citation_gap = set(decisions.missing) == {"citation"}
    if decisions.missing and not (citation_gap and decisions.conflicts):
        field = "input"
        if citation_gap:
            reply = ("Mình chưa đối chiếu được một quy tắc với nội dung gốc. Bạn trích lại câu áp dụng nhé?"
                     if vi else "I couldn't verify a rule against the original text. Could you quote the rule to use?")
            return field, reply, [], None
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
    literal = match["currency"] or match["unit"]
    if match["currency"] and match["unit"]:
        return
    if literal and (unit_key(literal) != chosen.unit or chosen.currency and literal.upper() != chosen.currency):
        return
    try:
        domain, value = number_value(match["value"], chosen.scope.field, chosen.unit, "")
    except (ArithmeticError, ValueError):
        return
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
            # Surface the same parsed claims that the server will check, before asking for
            # additional citations. No table rows, prior assistant prose or access grants.
            spans, _ = collect(self.scope, [s for s in self.inputs if not s.table], ())
            indexed = {s.key: s for s in self.inputs}
            data["parsed_parameters"] = [
                {"source": ref.source_id, "field": span.claim.scope.field,
                 "quote": indexed[ref.source_id].text[span.start:span.end]}
                for span in spans for ref in span.claim.evidence if ref.verified
            ]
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
                if self.resume.goal_quote:
                    data["confirmed_goal_quote"] = self.resume.goal_quote
        elif self.resume and self.resume.answers:
            data["confirmed_parameters"] = [summary(c, self.vi) for c in self.resume.decisions.resolved]

    def authority_sources(self):
        """A parameter response is evidence for that parameter, even on later turns."""
        choices = {r.evidence.source_id for r in self.resume.answers} if self.resume else set()
        if self.answer:
            choices.add(self.latest.key)
        return [s.text for s in self.inputs if s.kind == "user" and s.key not in choices]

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
        if not decisions.resolved:
            return
        for key in ("logic", "trigger"):
            selected = [c for c in decisions.resolved if (c.scope.anchor == "trigger") == (key == "trigger")]
            if selected and key not in facts["blockers"]:
                revised = any(c.supersedes for c in selected)
                kind = "user" if any(ref.kind == "user" for c in selected for ref in c.evidence) else "file"
                details = [summary(c, self.vi) for c in selected]
                if not revised and (prior := facts["decisions"][key]["detail"]):
                    details.append(prior)
                facts["decisions"][key] = {"status": kind, "detail": " · ".join(details)[:420], "revised": revised}
        if discovery["stage"] != "ready":
            return
        text = discovery["brief"]
        if self.answer and text == self.latest.text:
            text = self.inputs[0].text
        # Keep all agreed fields in the actual planner input. A ready model brief
        # can omit a file-only condition or still contain the rejected comparator.
        changes, present = [], set()
        for span in extract(self.scope, Source("user", "brief", text, digest(text))):
            candidates = [c for c in decisions.resolved if c.scope == span.claim.scope and c.subject == span.claim.subject]
            if not candidates:
                continue
            current = comparable(span.claim)
            match = next((c for c in candidates if comparable(c) == current), None)
            if match:
                present.add(match.id)
                continue
            same_side = [c for c in candidates if comparable(c)[0][0] == current[0][0]]
            if len(same_side) == 1:
                candidates = same_side
            if len(candidates) != 1:
                facts["blockers"].append("logic")
                return ("Bạn xác nhận lại khoảng giá trị cần lọc nhé?" if self.vi else
                        "Could you confirm the filter range?"), []
            chosen = candidates[0]
            present.add(chosen.id)
            start, value = span.start, label(chosen, self.vi)
            if chosen.op == "set" and chosen.scope.field == "minDays" and span.claim.op != "set":
                value = ("từ " if self.vi else "from ") + value
            elif chosen.op == "set" and span.value_start is not None:
                start = span.value_start
            if span.claim.op == "set" and span.claim.domain == "integer" and (op := ABOVE.search(fold(text[:start]))):
                start, value = op.start(), ("từ " if self.vi else "from ") + value
            changes.append((start, span.end, value))
        for start, end, value in reversed(changes):
            text = text[:start] + value + text[end:]
        for chosen in decisions.resolved:
            if chosen.id not in present:
                text += "\n" + summary(chosen, self.vi)
        if len(text) > BRIEF_LIMIT:
            facts["blockers"].append("logic")
            return ("Bạn rút gọn yêu cầu để giữ đủ các quy tắc nhé?" if self.vi else
                    "Could you shorten the brief so it can include the agreed rules?"), []
        discovery["brief"] = text
