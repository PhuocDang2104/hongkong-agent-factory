# Skill Recorder · web test

The demo is limited to synthetic invoices in the SSH-only test build. The public site, Enterprise
socket and legacy console keep their own routes and identities.

## Browser and API

The web client generates a random UUID per browser profile. Send it as X-Recorder-Session on
same-origin JSON requests under /api/pa. The server has one process and an expiring, bounded
in-memory workspace per ID. A restart drops test jobs. There is no cross-workspace listing.
Only the application can change workflow state. All amounts use integer VND.

* GET /context returns the six training invoices, DC-04 and the current job if any.
* POST /turn takes the synthetic utterance, locale, current task step, recent user turns,
  observed actions and confirmed settings. Selecting Live consents to send the masked sample
  to the server's fixed model. The reply is text plus optional choices for sign and scope.
  A turn cannot commit or run a job. The browser ignores replies from superseded revisions.
* POST /propose accepts a trace (open, map PO and amount, lookup, calculate, save), evidence for
  direction and row selection, title, source and expected prior job ID and version. A repeated
  submission of the same spec returns the current job. Only the six demo references are valid.
* POST /advance takes job ID, expected version and action. CONFIRM, PROPOSE, TEST and APPROVE
  resume the four Factory interrupts. APPLY activates the approved sandbox release. Stale or
  out-of-order writes return 409. Changing a plan invalidates its tests and approval.
* POST /run takes job ID, version, sample code or ALL, and optional replacement billed amount
  for one invoice. TESTED and APPROVED preview only. APPLIED commits a local sandbox receipt
  once per distinct input and release, under the same lock. No external workbook is written.

## Recorder

Collect only named practice actions inside the demo. Recording the screen is optional and local
to this tab. Do not collect keystrokes or the system clipboard. The sample replay and the day
example are labeled and use the same reducer. A typed formula resolves its direction. A bare
zero requires clarification. Ask about scope when unresolved. Consolidate presentation fields
on stop. Mock voice uses selectable transcript examples and local speech or captions only.
The runtime looks up PO and supplier, checks receipt, amount and duplicate vendor/invoice pairs
before filtering the displayed rows. Unknown or multiple matches require manual review.
