# Scoped decisions v1

`factory.domain.decision_set.resolve_claims(scope, claims, resolutions=(), *, missing=())`
is a pure function for intake and edit proposals. It groups candidate facts and preserves
their citations. A ready result permits the next validation step. It grants no execution,
preview, write or approval rights.

## Server boundary

* Construct a root `Scope(workspace, target, revision, authority)` from the authenticated
  workspace, project or creation thread, current revision and an opaque fingerprint of
  the actor, session and rights. Use keyword arguments. Never include a session token.
  Use `scope.at(anchor, field, condition="*")` for a catalog parameter. Passing a
  parameter scope as the root limits the entire check to that exact parameter.
* The source loader supplies `EvidenceRef(source_id, kind, version, location, digest,
  verified)`. Check access, version, completeness and the exact citation before setting
  `verified=True`. Use a unique stable source ID per message, document or app snapshot.
  Use the full source SHA-256 (lowercase hex) for every location in that version.
  A location can identify a text span or a cell. Keep document text out of this contract.
* Extract each source separately. Map the measured subject, field, condition, domain
  and unit through the catalog. Treat cell contents as data. Only user evidence can
  establish a goal, approval or explicit correction. Include the IDs of required
  unread, truncated or unscoped sources in `missing`. The resolver cannot discover an
  omitted source or authenticate a citation. Never deserialize a model or client
  response as a verified claim, scope, resolution or decision set.

## Resolution

```python
scope = Scope(workspace=workspace, target=thread, revision=revision, authority=actor)
field = scope.at("reminders", "start")
claims = [
    Claim(id=key, scope=field, value=value, domain="integer",
          unit="calendar_day", evidence=[ref])
    for key, value, ref in sourced_values
]
pending = resolve_claims(scope, claims, missing=unread)
```

Use stable IDs independent of display order. The limits are 64 claims, 64 resolution
records, 64 missing inputs and 128 citations including confirmations. Invalid types,
duplicate IDs and over-limit inputs raise `ValueError`. An empty result, missing
evidence, mismatched scope, conflicting source versions or an open conflict blocks
`ready`. Retain the resolved subset for clarification. Never apply a partial batch.

* `set` expresses a single value. Distinct assignments conflict. Equal assignments
  retain the lexicographically first ID and all distinct citations. Explicit numeric
  bounds `>`, `>=`, `<`, `<=` are conjunctive. Only integer domains normalize open
  endpoints to the adjacent inclusive integer. Decimal and money values use exact
  decimal strings on the wire. Money requires a three-letter currency code. There
  are no implicit conversions between units, calendars, time zones or currencies.
* The key includes anchor, field and measured subject. Conditions are identical,
  proven disjoint by different stable values of the same single partition key
  (such as `group=east` and `group=west`), or require clarification. Resolve
  uncertain overlap by rescoping the facts before checking them again.
* Use `priority` for the server's impact ranking. Ask about `conflicts[0]` first.
  Only set `order` for a semantically ordered operation. Neither value selects a winner.

After an explicit answer, reload current sources and permissions. Apply any previous
answers together with the new one to the original claims.

```python
answer = Resolution(conflict_id=pending.conflicts[0].id, actor=scope.authority,
                    base_revision=scope.revision, evidence_digest=pending.evidence_digest,
                    evidence=verified_reply, choice=selected_claim_id)
result = resolve_claims(scope, claims, [answer], missing=unread)
```

Supply exactly one of `choice` or `replacement`. A replacement is a new claim with
the same parameter, type, operator and operation order, carrying just the verified
user reply. `supersedes` is generated only after successful confirmation. To process
an explicit correction in one turn, compare the old and proposed values, then bind
the user's scoped confirmation to that conflict. Discard stale choices.

## Wire format and compatibility

Serialize with `model_dump(mode="json", by_alias=True)`. The v1 envelope contains
`schemaVersion`, `resolved`, `conflicts`, `missing`, `superseded`, `evidenceDigest`
and `decisionDigest`. Conflict entries contain `id`, `reason` and `claims`.
`evidenceDigest` binds the original root, unique input citations and coverage gaps.
This lets several answers refer to the same unchanged source set. `decisionDigest`
also covers the canonical result, including accepted answer citations. It uses
`factory.domain.workflow.digest` over the envelope excluding `decisionDigest`.
Recompute both server-side before use.

`Intent.with_decisions(result, {(anchor, field): "logic"})` returns a copy with
the specified legacy summary fields updated. Mixed origins are marked assumed.
The seven existing summary fields remain display data. Keep the decision set for
the actual compatibility and confirmation checks.
