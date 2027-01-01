"""Compile all proposed Tracker settings against one authorized, immutable revision."""
from copy import deepcopy
from dataclasses import dataclass
import re
import secrets
from time import time

from itsdangerous import BadData, URLSafeTimedSerializer
from pydantic import TypeAdapter

from factory.application.ports.studio import (
    PROCUREMENT, SUPPLIER, Change, Conflict, Outcome, ParameterEdit, Session, SupplierConfig,
)
from factory.domain import supplier
from factory.domain.decision_set import Claim, DecisionSet, EvidenceRef, Scope, resolve_claims
from factory.domain.intent import Intent
from factory.domain.workflow import digest
from .edit_capabilities import CATALOG_VERSION, EDIT_VERSION, EditDevice, edit_block, editable_parameters, outcome_payload
from .workflow_assistant import Question, mask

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


SESSION_KEY = "session:" + SUPPLIER


def _snapshot(username, token, version, items, base, client_version):
    actor = "procurement" if username == PROCUREMENT else "unauthorized"
    device = EditDevice(version=client_version, revision=version, baseRevision=base, verified_edits_v2=True,
                        phase=items.get("tracker", {}).get("phase", "idle"))
    # The login is tied to exactly one workspace. Never expose the login fingerprint.
    return EditSnapshot(digest(username), digest([username, token, actor]), actor,
                        SupplierConfig.model_validate(items.get("supplierConfig", {})), device)


def edit_receipt(change: Change, version: int):
    return {"desk": SUPPLIER, "savedRevision": version, "status": "verified",
            "id": str(change.id), "confirmationDigest": digest(change.proposalRef)}


class VerifiedEdits:
    """Short-lived, login-bound proposals. A process restart invalidates outstanding offers.

    The mutation row is durable and resolves retries even when the original offer has expired.
    """

    def __init__(self):
        self._signer = URLSafeTimedSerializer(secrets.token_bytes(32), salt="studio-edits-v2")

    def propose(self, username: str, token: str, view: dict, question: Question, edits: list[dict]):
        snapshot = _snapshot(username, token, view["version"], view["items"],
                             question.baseRevision, question.editVersion)
        prompt = mask(question.prompt)
        source = digest({"form": edits} if question.formEdits else {"request": prompt})
        result = compile_batch(snapshot, source, edits)
        if isinstance(result, Outcome):
            return outcome_payload(result)
        if not question.formEdits and (gap := source_coverage(prompt, edits)):
            return outcome_payload(gap)
        ticket = self._signer.dumps({
            "binding": result.binding, "edits": edits, "source": source, "lang": question.lang,
            "prompt": "" if question.formEdits else prompt[:420],
        })
        return outcome_payload(Outcome(kind="proposed", reasonCode="parameters_verified", nextAction="confirm"),
                               editVersion=EDIT_VERSION, baseRevision=view["version"], proposalRef=ticket,
                               changes=result.changes, preview=result.preview)

    def commit_edit(self, username, token, items, version, change):
        if username != PROCUREMENT or change.base != version or not items.get(SESSION_KEY, {}).get("versions"):
            raise Conflict()
        try:
            ticket = self._signer.loads(change.proposalRef, max_age=600)
        except BadData:
            raise Conflict() from None
        snapshot = _snapshot(username, token, version, items, change.base, change.editVersion)
        proposal = compile_batch(snapshot, ticket["source"], ticket["edits"])
        if isinstance(proposal, Outcome) or proposal.binding != ticket["binding"]:
            raise Conflict()
        session = deepcopy(items[SESSION_KEY])
        latest = session["versions"][-1]
        prior = Intent.model_validate(latest.get("intent") or {})
        fields = {(c.scope.anchor, c.scope.field): "logic" for c in proposal.decisions.resolved}
        intent = prior.with_decisions(proposal.decisions, fields)
        latest["intent"] = intent.model_dump(exclude_none=True)
        if ticket["prompt"]:
            meta = {"version": len(session["versions"]), "time": time()}
            vi = ticket["lang"] == "vi"
            text = "Đã lưu bản nháp. Chưa chạy quy trình." if vi else "Draft saved. The workflow has not run."
            session["messages"].extend([
                {**meta, "role": "You", "text": ticket["prompt"]},
                {**meta, "role": "Query", "text": text},
            ])
        Session.model_validate(session)
        proof = {**edit_receipt(change, version + 1), "preview": proposal.preview,
                 "decisionDigest": proposal.decisions.decision_digest,
                 "configDigest": digest(proposal.config.model_dump()), "intentDigest": digest(latest["intent"]),
                 "changes": proposal.changes}
        return {"supplierConfig": proposal.config.model_dump(), SESSION_KEY: session, "trackerEdit": proof}


def verify_effect(before, written, readback):
    """Check persisted values and the pure verification run under the same workspace lock."""
    if any(readback.get(k) != value for k, value in written.items()):
        raise Conflict()
    config = SupplierConfig.model_validate(readback["supplierConfig"])
    preview, _ = _preview(SupplierConfig.model_validate(before.get("supplierConfig", {})), config)
    if preview != readback["trackerEdit"]["preview"]:
        raise Conflict()
