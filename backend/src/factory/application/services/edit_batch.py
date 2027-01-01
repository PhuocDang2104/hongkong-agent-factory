"""Compile all proposed Tracker settings against one authorized, immutable revision."""
from dataclasses import dataclass
import re

from pydantic import TypeAdapter

from factory.application.ports.studio import SUPPLIER, Outcome, ParameterEdit, SupplierConfig
from factory.domain import supplier
from factory.domain.decision_set import Claim, DecisionSet, EvidenceRef, Scope, resolve_claims
from factory.domain.workflow import digest
from .edit_capabilities import CATALOG_VERSION, EditDevice, edit_block, editable_parameters

_EDITS = TypeAdapter(list[ParameterEdit])


@dataclass(frozen=True)
class EditSnapshot:
    workspace: str
    authority: str
    actor: str
    config: SupplierConfig
    device: EditDevice


@dataclass(frozen=True)
class EditProposal:
    config: SupplierConfig
    decisions: DecisionSet
    changes: list[dict]
    preview: dict
    source_digest: str
    binding: str


def source_coverage(prompt: str, edits: list[dict]) -> Outcome | None:
    """An omitted amount is not permission to silently execute the rest of a request.

    The model normalizes strict integer day bounds before this check. Match each distinct
    numeral to its own candidate, allowing repeated equivalent assertions. This is a
    conservative coverage check, never a natural-language parser or write authorization.
    """
    values = set(re.findall(r"(?<!\w)-?\d+(?:\.\d+)?(?!\w)", prompt))
    if not values:
        return None
    candidates = []
    for edit in edits:
        n = edit.get("value")
        if type(n) is int:
            allowed = {str(n)}
            if edit.get("target") in {"minDays", "reminderDays"} and n > 0:
                allowed.add(str(n - 1))
            candidates.append(allowed)
    # An amount used by another operation cannot hide a missing field.
    def covered(remaining, choices):
        if not remaining:
            return True
        if len(remaining) > len(choices):
            return False
        value = min(remaining)
        return any(value in domain and covered(remaining - {value}, choices[:i] + choices[i+1:])
                   for i, domain in enumerate(choices))

    if len(candidates) > 6 or not covered(values, candidates):
        return Outcome(kind="needs_input", reasonCode="incomplete_parameters", nextAction="clarify")
    return None


def _measure(config):
    evidence = {}
    rows = supplier.reconcile(config, {}, evidence)
    ids = [row["id"] for row in rows]
    drafts = [row["id"] for row in rows if supplier.eligible_for_reminder(row, config)]
    return ids, drafts, evidence["join"]


def _preview(before, after):
    old_rows, old_drafts, source = _measure(before)
    rows, drafts, _ = _measure(after)
    # Compare identities, including ordered output, without disclosing row contents.
    affected = (set(old_rows) ^ set(rows)) | (set(old_drafts) ^ set(drafts))
    if before.language != after.language:
        affected |= set(drafts)
    return {
        "before": {"rows": len(old_rows), "drafts": len(old_drafts)} if source else None,
        "after": {"rows": len(rows), "drafts": len(drafts)} if source else None,
        "affected": len(affected) if source else None,
        "externalWrites": 0,
    }, digest([source, old_rows, old_drafts, rows, drafts])


def compile_batch(snapshot: EditSnapshot, source_digest: str, edits: list[dict]) -> EditProposal | Outcome:
    """Accept normalized assignments only. Scope, capabilities and evidence are server-owned."""
    config, device = snapshot.config, snapshot.device
    if denied := edit_block(config, snapshot.actor, device):
        return denied
    specs = {spec.id: spec for spec in editable_parameters(config, snapshot.actor, device)}
    invalid = Outcome(kind="unsupported", reasonCode="unsupported_parameter", nextAction="revise")
    if not 1 <= len(edits) <= 6:
        return invalid
    try:
        batch = _EDITS.validate_python(edits, strict=True)
    except ValueError:
        return invalid
    scope = Scope(workspace=snapshot.workspace, target=SUPPLIER, revision=device.revision,
                  authority=snapshot.authority)
    claims = []
    for index, edit in enumerate(batch):
        spec = specs.get(edit.target)
        if not spec:
            return invalid
        try:
            value = spec.read(spec.compile(config, edit.value))
        except ValueError:
            return Outcome(kind="needs_input", reasonCode="invalid_parameter_value", nextAction="revise",
                           field=spec.field, anchor=spec.anchor)
        evidence = EvidenceRef(source_id="instruction", version=str(scope.revision), kind="user",
                               location="request", digest=source_digest, verified=True)
        claims.append(Claim(id=f"{spec.id}.{index}", scope=scope.at(spec.anchor, spec.field),
                            value=value, unit=spec.unit or "", evidence=[evidence],
                            domain="integer" if type(value) is int else "scalar"))
    decisions = resolve_claims(scope, claims)
    if decisions.conflicts:
        target = decisions.conflicts[0].claims[0].scope
        return Outcome(kind="conflict", reasonCode="conflicting_values", nextAction="clarify",
                       field=target.field, anchor=target.anchor)
    if not decisions.ready:
        return Outcome(kind="needs_input", reasonCode="incomplete_parameters", nextAction="clarify")
    updated = config
    changes = []
    for claim in decisions.resolved:
        spec = specs[claim.scope.field]
        if claim.value == spec.read(config):
            continue
        updated = spec.compile(updated, claim.value)
        changes.append({"anchor": spec.anchor, "field": spec.field, "unit": spec.unit,
                        "before": spec.read(config), "after": spec.read(updated)})
    if not changes:
        return Outcome(kind="no_change", reasonCode="already_configured", nextAction="view")
    preview, measurement = _preview(config, updated)
    binding = digest([CATALOG_VERSION, snapshot.actor, scope.model_dump(), decisions.decision_digest,
                      config.model_dump(), updated.model_dump(), changes, preview, measurement])
    return EditProposal(updated, decisions, changes, preview, source_digest, binding)
