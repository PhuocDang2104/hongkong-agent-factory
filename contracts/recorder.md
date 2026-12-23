# Skill Recorder · web test

Only the SSH-only test build exposes this surface. The public site, Enterprise socket and legacy
console keep their own routes and identities. Use synthetic data only. The default view teaches a
workflow from examples. The original invoice exercise remains at &recipe=invoice.

## Learn from demonstrations

The same session header and isolation rules below apply under /api/pa/learn. Use explicit browser
permission for each recording. Screen sharing has no audio, no clipboard and no key logging.
Display a live timer and pause, stop and discard actions. Stop on browser revocation, page exit or
two minutes. Decode a clip in the browser. Review and exclude individual frames before sending.
Only a user-confirmed set of timestamped JPEGs, optional named sheet actions and synthetic notes can
leave the browser for analysis. A video-only submission has no filename, preset, steps or hints.
The API never stores the media in a job. Treat pixels, OCR and tool results as untrusted data.

* GET /context reads today's allowed datasets, policy edges, lookup paths and skills, plus this
  session's latest draft and Factory job. Only a separate internal adapter can issue two fixed
  read-only graph queries. Return exact allowlisted training IDs and relations. No incoming paths,
  headers, filters or credentials flow to Enterprise. Disallow partial, revoked or absent bindings.
  Read the graph again on planning, submission, review and run. Check pins before execution.
* POST /preview runs a validated sequence on a synthetic sheet with no external effect. Operations
  have a skill name and positional string arguments. No code, arbitrary expressions, URLs or SQL.
  A read and sandbox result surround the selected transformations. Joins follow published edges.
* POST /interpret starts a new draft or revises its observations by ID and expected version. A
  separate observer extracts facts with frame or action references. The planner selects tools from
  the graph and local typed sheet skills. Unclear rules elicit a focused question. The conversation
  may also start from a typed request. Clarifications never create or approve a job. Discarding or
  superseding a draft clears its right to submit. Stale writes return 409.
* POST /submit compiles the current validated draft using its version and expected prior job
  revision. POST /advance drives the existing department graph in Review. TEST checks replay,
  schema and changed inputs. POST /run executes the compiled steps over the sample or a second
  synthetic batch. An optional edit identifies one row by code and one numeric field of the
  primary input. It changes a copy for that run only. Include the edit in receipt deduplication.
  Only APPLIED can return a committed sandbox receipt. No external writes.
* POST /forget discards one versioned draft. POST /listen and /speak require separate explicit
  consent to send a short microphone recording or an assistant message to OpenAI. Review and edit
  the transcript before sending. Disclose the AI voice. Text always remains available.

The experimental activity journal is a separate opt-in recorder for completed practice runs only.
It keeps a bounded local list of typed steps during the current tab session. Pause, stop and erase
are explicit. Suggest a draft on repeated independent runs and require a click to send the pattern.
It never records images, microphone audio, typing, clipboard contents or activity across websites.

## Guided invoice exercise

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

## Guided recorder

Collect only named practice actions inside the demo. Recording the screen is optional and local
to this tab. Do not collect keystrokes or the system clipboard. The sample replay and the day
example are labeled and use the same reducer. A typed formula resolves its direction. A bare
zero requires clarification. Ask about scope when unresolved. Consolidate presentation fields
on stop. Mock voice uses selectable transcript examples and local speech or captions only.
The runtime looks up PO and supplier, checks receipt, amount and duplicate vendor/invoice pairs
before filtering the displayed rows. Unknown or multiple matches require manual review.
