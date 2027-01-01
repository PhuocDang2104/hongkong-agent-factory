# Verified Studio edits

An authenticated workspace snapshot can advertise `editVersion: 2` when the server enables
`verified_edits_v2`. Clients echo `editVersion` and the workspace `baseRevision` in
`POST /api/v1/studio/assist`. These fields describe compatibility. Only the server knows
the enabled flag, current version, role and Tracker state. Older servers receive the old
request. A version mismatch, stale workspace or locked review cannot offer an edit.
Clients can still show `reply`, including text from an older server.

The server selects parameters from `editable_parameters` for the current workflow.
Each parameter has a stable field ID, anchor, JSON schema, unit, operators, effect and
preview support. The schema follows `SupplierConfig` or the list of `ReportRule` objects
on a table report. A report needs known source columns. Tracker needs the procurement
role, the Studio platform and a connected workflow.

| Anchor | Parameter | Meaning |
| --- | --- | --- |
| filter | minDays | Inclusive waiting days of contracts retained |
| filter | activeOnly, readyOnly | Filter on supplier activity or contract readiness |
| filter | sort, limit | Order and then cap rows at this step |
| gmail | reminderDays | Inclusive waiting days for drafts on remaining unready rows |
| gmail | language | Draft language, available only on the enabled reminder branch |

The model uses one `propose_canvas_edits` call for up to six changes. Each parameter
change contains `op`, `target` and a typed JSON `value`. The server resolves `target`
against this workflow's catalog. `set` specifies the stored value. For whole calendar
days, `ge` includes the boundary and `gt` advances it by one day. Both the original
threshold and the inclusive result must fit the field domain. No path, approval,
signature, delivery, schedule activation or arbitrary configuration is a parameter.

The advisor returns normalized `parameterEdits` entries with `target` and `value`, the
`catalogVersion` and an `outcome`. These are candidates for server-side batch validation.
Applying a change needs the separate confirmation and revision checks at the write
boundary. A model call has no write authority. An invalid group has no executable subset.
An explicit requirement note uses the existing `requirement` field with `intent_only`.

`outcome` contains `kind`, `reasonCode`, `nextAction`, `retryable` and optional
`field`, `anchor`, `traceId`. Clients translate the reason code. Only a validated
`proposed` change with confirmation data can offer Apply. `needs_input` and `conflict`
need clarification. `unsupported`, `policy_denied`, `skipped`, `no_change`, `stale`
and `transient_error` carry no mutation. Retry only when allowed, with a refreshed
snapshot after a stale response.

## Confirming a Tracker edit

The server enables v2 with `ATOMS_VERIFIED_EDITS_V2=1`. Chat and the settings form
both call `POST /api/v1/studio/assist`. The form supplies a bounded `formEdits`
array of typed assignments instead of asking a model to infer the values. All
assignments pass through the same capability and decision checks. Conflicting
assignments, missing amounts and invalid groups return no preview or reference.

A proposal includes `baseRevision`, `changes`, a `preview` and a signed
`proposalRef` valid for ten minutes in the originating login. Each change gives
its anchor, field, unit and values before and after. The preview compares ordered
Tracker rows and eligible drafts on the synthetic source. Counts are null if the
source is empty. Previewing makes no writes. A process restart invalidates pending
offers. Keep references in memory and out of logs.

After explicit confirmation send `{base, id, items: {}, editVersion: 2, proposalRef}`
to `PUT /api/v1/studio/workspace`. Never combine the confirmation with other writes.
Under the workspace lock the server checks the idempotency key before opening the
reference, recomputes the proposal and saves config, intent and receipt together.
It reads back the saved values and repeats the pure measurement before committing.
Raw writes cannot change the protected parameters. Canvas layout, explicitly edited
topology and schedule presets remain separate. The public Tracker API still owns
run transitions, approvals, schedule activation and the internal outbox.

On timeout read the workspace first, then retry the identical body if necessary.
The response's `effectProof` and the workspace's read-only `trackerEdit` marker
identify the same mutation, saved revision and confirmation digest. Verify the
actual configuration against every proposed field and recheck the preview. A later
workspace version requires a refresh. Saving a draft never starts a run.
