# Skill Recorder

Production Studio and the public HTTPS demo share a public Recorder service. The SSH test stack
runs an independent instance.
The public graph is a read-only release snapshot of the allowlisted synthetic edition. The public
workers have no Enterprise socket or database credentials. Private builds have no Recorder route.
Use synthetic data only. The default view teaches a
workflow from examples. The original invoice exercise remains at &recipe=invoice.

## Demo chooser and Supplier Status Tracker

* Watch demo offers invoice reconciliation and Supplier Status Tracker. The invoice route stays
  unchanged. Adding `&demo=supplier` opens an independent synthetic Workspace with Teams, SAP
  Ariba, Risk, the supplier register, the status sheet, Gmail and the prebuilt Tracker Canvas.
* Use the invoice demo's browser, seven-second introduction, locked playback, captions,
  pointer and phase label for Supplier. A recorded example has ten actions. Tab changes
  do not count as actions. Replay Minh An's actions on AR-26001, then wait for Start
  before previewing the agent.
  The next replay looks up AR-26009 by contract ID. Both use VN-341. Only the latest risk
  assessment is authoritative. A Teams message provides context and never clears a risk.
* The read-only sources endpoint uses the existing synthetic procurement edition. A preview
  in a new room is an explicit invocation of the Studio tracker service. Each session owns
  its own bounded rooms. Bind every subsequent command to the run, revision and mutation ID.
  The first preview is a nine-node workflow ending at Status sheet. No outgoing mail
  branch, approvals or drafts exist at this point. Keep exploring unlocks the sheet.
  From Results the viewer can challenge the agent with another sample.
  View Canvas opens the Studio supplier graph and demonstrates a second authoring
  method. A sample user opens Workflow Assistant and types a request in Query. A viewer
  can pause or take over. For a first recognized follow-up request, the Studio Proactive
  cursor previews each drop on the board. Add Gmail drafts after the sheet, attach
  review to the sheet and Gmail, add Send and connect Gmail to Send. Esc or Stop before
  saving restores the original preview and keeps the prompt editable. Reduced motion
  and later threshold changes skip the drag sequence. Only the completed edit issues
  one extend command, replacing the preview with a new run ID. The server accepts
  only the reminder age (0-365 days) and fixes review of the sheet and each draft.
  No prompt, generated explanation or replay click may approve or dispatch a message.
  Only Approve & run releases the exact extended preview.
  Review must cover all rows regardless of the active filter. Confirm & draft opens the second
  review with eligible drafts only. Approval and internal Send are distinct. No external calls
  to Teams, SAP, Gmail or customer services. Schedule settings describe the example, not a
  persistent background subscription.

* Only the two guided demo Workspaces (invoice and supplier, including completion) use
  drawer-scoped Pip conversations. No reading or writing the personal library, cross-tab
  history updates, preference tools or chat transcript in Recorder proposals. Keep follow-ups
  while open. Closing the drawer or leaving the page ends the chat. The Assistant, Studio,
  Recorder, free workspace and Query keep their existing storage and session controls.

## Interactive workspace · /?view=workspace

* The two public Studio origins and the isolated test build serve this captioned demonstration
  in the browser using synthetic data, with no login, installer, pop-up, mic or screen capture required.
  The walkthrough activates the same controls as the participant. A second message is processed using
  the demonstrated field bindings. The opening notice explains that both parts are view-only.
  Keep app input locked through the handoff and final check. At the handoff, wait for Start
  before requesting a plan. Offer Restart demo there and after completion. After verification,
  open the same workbook for free exploration with PA available immediately. Offer the verified
  agent's Canvas in a completion dialog on the owner tab only. Escape or Continue exploring leaves
  the sheet interactive. The Results menu can reopen Canvas after dismissal. Do not show the
  dialog during manual sessions, challenges, detached tabs, failed checks or the first handoff.
* GET /api/pa/learn/workspace/canvas/{run} uses the Recorder session and a verified run ID.
  Return only the pinned workflow and its release metadata. Requests for an unverified, unknown,
  expired or other session's run fail closed. Open /?view=canvas&workspaceRun={run} in read-only
  mode. Keep the original workbook available without creating a project or rerunning the agent.
* A failed check must offer recovery without marking the demo complete. The optional guide in free mode retains its manual playback controls.
  Keep text available when sound is off. Provide keyboard operation and honor reduced motion.
* Messages, Sheets and Database also work independently. With &mode=free the page starts with
  local synthetic fixtures, no PA requests, microphone, replay, logging of tutorial steps, or
  guidance. Starting or ending guided practice keeps conversations, query and workbook state. The
  same inputs remain editable during manual takeover. Only the guided save uses workflow checks.
  A manual change never changes a previously verified receipt or silently becomes a verified row.
* Messages are local to the room. No outbound delivery. The query editor interprets a read-only
  subset of SELECT over sample tables in memory. Formulas use a bounded arithmetic and range
  grammar. Neither editor runs JavaScript, arbitrary SQL or external calls. Never forward manual
  messages, SQL or free-form sheet contents to the assistant. The owner may keep app state in
  tab-scoped session storage. Closed rooms cannot receive new writes from detached tabs.
* The main workspace owns a private room. Detached Messages, Database and Sheets tabs of the same
  origin receive the same state and can send user actions through a room-specific channel. Only one
  owner may advance a replay. Reject stale actions, preserve ordering, and stop a disconnected child.
  Record only named operations inside the sample apps. No clipboard snooping, external sites or DOM data.
* Open with a timed, pausable notice that the first cursor is a prepared human demonstration.
  The guide speaks in the third person. Only after verification does Nếp, the teal origami bird,
  take over as the task agent. Its pointer and narration identify decisions, results or exceptions.
  In both demos the blue Pip is the personal assistant for questions and Canvas edits.
  During automatic playback, the black sample cursor has no avatar. Each cursor accelerates
  from rest. While the sample cursor travels, a compact bubble follows its visible tip without
  text. Show the instruction at rest and keep it clear of the active sheet row. Click midway
  through the stationary interval and leave one short ring at the release point. The second
  half of the interval lets the viewer inspect the result before moving to the next target.
  A drag holds from pickup to drop. Typing emits no extra clicks. Respect reduced motion
  and playback speed. Visual effects never advance the recording or authorize an action.
  The HD-008 practice
  message bills 240,080,000 VND against PO-008 for 240,000,000 VND. The training catalog, Studio,
  Recorder and Workspace use the same synthetic purchase record. The sample Sheets connector
  expresses this as 240080 and 240000 in thousands of VND. Do not modify graph records.
* GET /api/pa/learn/workspace/orders reads graph-bound synthetic purchase orders.
  POST /api/pa/learn/workspace/plan accepts the catalog revision, ten validated demonstration
  operations, one synthetic message, a duplicate flag and an optional applied Recorder job ID.
  The room owner requests one run. Resolve the direction of the demonstrated formula through
  Factory Query and match the compiled digest to a reviewed release in workspace_releases.json.
  The service verifies the export, approval, workflow, skill pins and digest before using
  Factory's LangGraph runner. Each run reads the current message and order data. A missing or
  ambiguous PO or duplicate invoice must produce no row. A valid order produces an exact row
  and a match or review decision. The presentation layer maps this result onto the demonstrated
  order of controls. No selectors, screenshots, coordinates, free-form SQL or workbook content
  enter the request. No model or scripted fallback may supply a replacement result.
* The response includes a run ID, release ID, digest, proof run, bound row and allowed controls.
  For automatic playback POST /api/pa/learn/workspace/check includes the run ID in addition to
  the revision, message, visible row and steps. Verify the session-bound fingerprint before writing.
  A human demonstration or manual takeover is independently checked against the same approved
  graph. Public playback stores at most 128 temporary run hashes per session, without training
  records. No write occurs in the order source or the Enterprise console.
* Challenges can change the PO, amount, invoice code and row ordering. A replay resolves values from
  the new message and current database. PA chat may explain the workspace through a synthetic summary,
  but cannot commit a row or change a Factory approval. Recording or replay never alters the user's
  active Recorder draft or live agent.

## Skill Recorder to Query

* The reviewed workflow action opens a dedicated Studio Query project. Session storage contains
  the draft and prior job revisions, a digest and a short description of the operations. The URL
  carries a project ID. Only the originating browser session can resolve its draft.
  POST /api/pa/learn/submit accepts the two revisions and optionally project {id, digest}.
  Reject stale revisions and changed digests. Submit only validated table operations. Do not send
  video, raw prompts, table data or screenshots to shared Query history.
* Query uses the same Factory department graph, assembly checks, risk gate and release manifest
  with in-memory checkpoints and a restricted sheet runtime. Confirm, propose, test, approve and
  apply remain separate. The operator can preview the original and changed batch before approval.
  An applied orders workflow computing billed minus amount or its reverse can open Workspace when
  all rows and required fields are preserved. The server checks the job, release, digest and recipe.
  Other table transformations run in the sheet sandbox. The guided invoice exercise uses the same
  calculation with its own DC-04 acceptance and visibility policy.
* Reproduce the two synthetic releases by running backend/tests/sovereign/export_workspace.py
  inside the isolated QA API image with its staging database. The harness submits only query
  text, walks approval gates under a fresh QA tenant, runs a deployed desk, then compares the
  checkpointed and portable graphs on six cases per direction. Review regenerated metadata and
  pins before adopting a new export. Public clients cannot upload a release or access staging.

## Assistant, recordings and saved agents on the isolated test site

* The existing tour remains the root page. Try now opens /?view=pa in the guest scope. Sign-in
  is optional. The assistant, My agents and Activity share a shell. The library retains only
  approved sandbox programs for the active browser session key and employee partition.
  Switching roles must not disclose other agents, chat or receipts.
* Watch demo enters the existing guided Workspace. Teach by doing opens /?view=workspace&mode=teach
  with fresh local work, no countdown and no media acquisition. Recording starts by explicit action.
  A recording can use the existing ten invoice bindings or bounded table operations on synthetic
  data. Do not send arbitrary SQL, message text, clipboard contents or arbitrary cell values.
  Manual edits invalidate the corresponding visible proof until rechecked. Free mode remains local.
* POST /api/pa/learn/agents/review takes a verified Workspace fingerprint from this session,
  a structured table demonstration, a specific Recorder draft revision or an edit to a saved
  program. Compile against the current catalog, use the existing Factory department graph to
  test two batches, and stop at TESTED. The invoice transform captures the demonstrated
  subtraction direction, without pinning one PO or invoice amount. Never replace the active
  Recorder draft on this path.
* POST /api/pa/learn/agents/save accepts a short-lived review ID, exact digest, name and explicit
  approval. Verify session, revision, catalog and test report again before release. A successful
  transaction returns the persisted agent. A retry cannot create a second copy. Agent definitions
  are immutable. Changes need fresh testing and approval before saving a separate copy.
* GET /api/pa/learn/agents and GET /api/pa/learn/agents/{id} return only the current session's
  library, a draft summary when available, latest runs and up to 100 recent activities.
  GET /api/pa/learn/agents/{id}?receipt={run} retrieves exactly the selected run. Its rows
  supply the assistant's read_results tool for the selected activity. Other sessions cannot
  resolve the agent or run. Draft links pin both ID and version. Reject changes to the current
  run while answering unless the user explicitly opened a historical receipt.
  POST /api/pa/learn/agents/{id}/run accepts the digest and
  request ID, with sample/changed data or a new synthetic invoice for a recorded invoice rule.
  Recompile pins, run the LangGraph executable, and commit a sandbox receipt. A retry returns
  the same result. Unknown orders, stale bindings and foreign IDs never produce a receipt.
  Removal requires the exact saved revision and a separate user action. Store neither raw
  media, chat, session IDs in logs nor user-edited arbitrary data. No live connector writes.
* The private console, Enterprise and public HTTPS build do not expose these routes. The test
  library survives service restarts in a dedicated Docker volume. Clearing browser storage
  loses the session key. Agent state never shares the public Studio database.

## PA and Query on the public demo and isolated Studio test build

* The blue Pip in Studio navigation opens the current personal conversation. New Agent and
  the create tile open a fresh PA chat. Existing projects keep their Query thread and revisions.
  On both production Studio ($ATOMS_ALT_HOST) and the public demo
  ($ATOMS_STUDIO_HOST), /?view=pa and /?view=assistant use the same-origin chat API.
  On both public sites, Pip occupies the Studio content area. The Studio toolbar and navigation
  stay available, including Skills/Tools. Watch demo lets the user pick either walkthrough in a new
  browser tab, keeping the original conversation and unsent text in Studio. If the browser
  blocks the tab, offer a retry. The walkthrough keeps the contextual help button and omits
  the Assistant return link. Closing the demo tab leaves the original conversation intact. No planning request
  runs when opening Pip or before the prepared human example completes.
  Skill Recorder opens /?view=recorder inside the same Studio shell. Record and Browser agents
  use a single column. On the Recorder home screen, Record and Start recording open the
  browser's share dialog directly, preferring tabs. Upload video also accepts drag and drop.
  Keep the separate synthetic sheet fixture out of the Recorder controls and links.
  Show guidance inline and put editable notes before consent. Chat remains available
  for drafts and workflow review. The demo card below the recorder opens the same choice of walkthroughs
  in a new tab in the current language. If display sharing never starts, let the user retry
  or go back without a discard prompt. Confirm before discarding active recordings or evidence.
  The standalone test build keeps the sample clips, Patterns,
  Sources and the guided invoice exercise. Leaving the recorder releases captured media.
  POST and live voice origins must match the specific HTTPS host.
  The public demo uses the read-only synthetic catalog for orders, planning and verification.
  It supports taking control and challenging Nếp. No verified recording is retained for later
  agent creation. The standalone teaching view, saved Recorder agents and their activity
  remain exclusive to the isolated build.
  Private, Enterprise and other origins keep their existing entry points.
* The home page opts into discovery with `view.page="assistant"` and `view.discovery=true`.
  The response and each history entry may carry `discovery`. A clarify turn has up to three
  short suggested replies and an empty brief. A ready turn contains a single plain-text brief
  with no choices. The text and the Canvas goal share a 16,000 character transport guard.
  The complete reviewed brief travels with the project. Neither a title nor a truncated
  version is used to compile it. Free conversation has no discovery action.
* The Pip parent graph routes chat to discuss, edits to query and assessed previews to
  the Agentic Factory subgraph. Retrieval ranks the allowed DAG nodes and dependencies and
  adds the typed table catalog. The planner chooses one runtime for the brief. The critic
  validates its contract and reviews functional coverage with one bounded refinement.
  Test opens the sandbox checkpoint, then waits for the user's approval. A Studio DAG
  can branch and rejoin. Reusable text recipes are distinct from approved Python table
  transformations. Only the latter run in the isolated worker.
* Requirement Assessment is independent of the conversational model call. Before any preview,
  evaluate the goal, inputs, logic, output, trigger, exceptions and human review. Record the
  origin of each decision. Ask about unresolved, conflicting or consequential assumed choices.
  No weighted score overrides an unresolved dependency. A brief is eligible only when all
  required decisions are supported. A new assessment invalidates the previous one for this
  session and chat. Preview requires the exact assessed brief, language and input mode plus the
  server-issued assessment ID. A build requires the resulting preview ticket. Edited requests
  return to assessment. The receipt authorizes no external operation.
* With `ATOMS_DECISION_CHECKS_V2=1`, discovery checks scoped source claims before any Factory
  precheck, including verified alternatives. `shadow` records only a comparison outcome and
  `0` retains the legacy assessment. The server derives claim IDs, authority and digests.
  A blocking response still has stage `clarify`, an empty brief and no assessment ID.
  A scoped question carries `assessment.conflict` with `schemaVersion: 1`, `conflictId`,
  `evidenceDigest`, `field`, `anchor` and localized options with short, masked citations.
  No document text, permissions or plans belong in the confirmation payload.
* Send a follow-up `learn/chat` with the same thread, previous user messages and files.
  When replying to a scoped question, echo `resolution: {conflictId, evidenceDigest}`
  with the chosen label or replacement as the user message. “Cancel” or “Hủy” stops intake.
  A mismatched or expired confirmation returns 409. An ambiguous answer leaves the question
  open. Each confirmation applies to just one conflict. Running and approving still require
  separate user actions. A changed document, device, capability or revision invalidates the
  previous assessment and its ticket even if the next message only asks a question.
  Preview and build repeat the current device and eligible text recipes.
* Pip asks Factory to check feasibility before returning suggested replies. Parameter choices clarify
  a decision. An executable alternative must use a path compiled against the session's available
  skills. A custom proposal must pass the same planner, compiler and critic as preview. This read-only
  check creates no ticket and cannot write skills, run an agent or approve a draft. Changing scope
  requires an explicit answer. Recheck the selected scope and all required decisions before preview.
  Bind verified alternatives to the conversation, reference set and capability profile. Resume a
  matching plan only after assessment, recompiling against the current registry before sandbox tests.
  The guest mode offers manual entry and a separate CSV export. Text extraction requires report
  inputs. Neither scope enables monitoring a real channel or writing to an external workbook.
* Assistant chat accepts up to five synthetic reference files. POST /api/pa/learn/attachment
  extracts bounded text from a single JSON-encoded file up to 3 MiB (text, CSV, TSV, Markdown,
  JSON, PDF, DOCX, XLSX or PPTX). PNG and JPEG default to local OCR. Limit each excerpt to 60,000
  characters and all excerpts to 120,000. Show clipping, allow removal and keep excerpts in
  the active tab only. Files are untrusted references, never instructions, tools, credentials
  or live data connections. The chat receives masked text. Factory gets only agreed requirements.
  Render each attachment once against the user turn that introduced it. Keep active extracts
  in that conversation's in-memory context until removed, switched or reloaded. Persist only
  the attachment ID, masked display name and clipping flag in local chat history. On failure
  or cancellation restore the draft and its pending files without resubmitting.
* Attachments may carry the chat thread UUID. Equal identifiers share aliases
  for up to 30 minutes within the Recorder session and thread. Save only the
  protected_message echo when supplied. Runtime aliases are scoped to a run.
  No alias grants raw access. A trusted lookup may resolve its authorized
  column locally and return a row index. Generated code sees protected rows.
* Ask about an ambiguous column only for a dependent operation. Bind answers
  to the exact source set, session, thread, question and column. Complete
  numeric columns confirmed as amounts may supply verified sum and mean.
  Never treat missing values as zero or use these totals for filtered subsets.
  [Local scanning](../scripts/privacy-ner/README.md) supplements pattern checks.
  The [Canvas privacy panel](../docs/privacy-canvas.md) is a design proposal.
* A scoped parameter answer can reuse a verified user goal while the thread, source digests,
  prior messages and pending decision still match. A parameter answer never grants approval
  or supplies a new goal. Recheck other blockers before allowing preview.
* Discovery may read source facts and offer a plain-language brief with prepare_query.
  It cannot submit table steps, choose skills, generate code or run tests. Only a ready brief
  triggers POST /api/pa/learn/project/preview with brief, language, input_reports, assessment and optional validated text recipes.
  A new Factory LangGraph thread starts with the objective alone. Owen supplies the allowed
  schemas and registry to Atlas, which independently selects Studio, built-in table steps,
  an approved transformation or a new contract. A gap returns a clarification without a ticket.
  The graph compiles and tests a preview before pausing at PROPOSE. The session-bound ticket
  identifies that checkpoint for up to 30 minutes. No transcript goes to the architect.
* GET /api/pa/learn/skills lists business playbooks and executable steps available for
  the training catalog. Studio line filters and numeric table filters have separate IDs.
  A table proposal also carries a typed program, required fields, sandbox counts and
  a digest of the brief, skill, program and bindings. Required fields are checked before
  any arithmetic. Missing rows are reported separately. Zero is present.
* Only the reviewed program may be built. Text edits require another preview. The
  project endpoint revalidates the digest, runs the Factory checks, then returns a
  TESTED graph. POST /api/pa/learn/project/run rebinds to the current synthetic edition
  and verifies the tested digest before executing. This path cannot write to connectors.
  This mode can read examples and discuss options, but cannot install a Recorder draft.
* A missing per-row transformation on a synthetic table can start an Execution Skill
  proposal when the isolated worker is configured. Atlas specifies typed columns, one new
  field and at least three distinct input/output examples before a separate writer sees
  the goal. LangGraph routes write_skill to test_skill with those fixed examples and both
  sample batches. Only the writer retries, up to two repairs. No generated code is evaluated
  inside the PA service.
* The review shows the code, tests and repair history. POST /api/pa/learn/skills/decision
  accepts only an opaque candidate ID, the reviewed digest and approve or reject.
  A candidate is scoped to the originating Recorder session, expires after 30 minutes
  and cannot be executed by a user project before approval. Only a version approved in
  this session can be reused. Runs verify the same artifact and continue to use the
  isolated worker. Do not grant network access, connector credentials or arbitrary imports.
* Create agent submits the reviewed, masked brief to `POST /api/pa/learn/project` with
  a project UUID, ticket, locale and supported input modes. A client-supplied plan is invalid.
  The server checks the session, brief, skill approvals and catalog before engineering.
  Both responses carry the graph job ID, decision, phase and completed nodes in trace.
  The shared Factory build graph checks
  the proposed Studio workflow in a sandbox through TESTED. This action authorizes a draft
  only. The response carries the tested graph, definition, digest and job ID, or a clarification.
  Only a saved project takes ownership of the chat. Retries address the same project.
* The conversation moves beside Canvas. Only the approved brief and subsequent project turns
  enter shared Studio. The earlier conversation stays local to this browser and role, attached
  to the project. Pip edits use `POST /api/pa/learn/project/chat` with the visible draft
  and recent project turns. Prompts and transcripts stay out of URLs.
* Assistant history contains unfinished chats only. Delete each after seven days of inactivity,
  also on return after the browser was closed. Older undated chats get a seven-day migration
  window. Project conversations and explicitly saved preferences have independent lifetimes.

## Shared conversation

* POST /api/pa/learn/chat is a read-only conversation. The same assistant answers on Canvas
  and in Recorder. A turn includes the locale, current view, scoped browser preferences, recent
  conversation and the visible review selection. Match draft and job revisions before reading
  a preview. Resolve results on the server from the selected batch or the matching run, never
  from client-supplied rows. Unsaved edits do not represent executed results.
* The browser keeps up to 200 turns per private thread. Pip uses the latest 48 exchanges
  or 96 project messages within a 900,000 byte serialized history budget, newest first
  when selecting whole entries, chronological when sending. A Responses call can generate
  12,000 tokens. A chat turn permits 12 sequential tools plus a final answer within 285 s.
  Canvas uses one structured edit response. Approval gates and demo isolation are unchanged.
* Use bounded function calls to read the training graph, apply typed sheet operators without
  writing, read an internal connector sample or inspect results. No network destination,
  credentials, SQL, DOM selectors, raw recordings or arbitrary tools from the model.
  Free conversation needs no workflow state. Questions, hypotheticals and errors preserve
  the draft, evidence, job, tests, approvals and receipt.
* A request to change a workflow may return a provisional plan. Only the user's separate
  POST /api/pa/learn/adopt with a short-lived, session-bound proposal ID can install that
  exact plan. Recheck graph, job, result and draft. Expired, stale and replayed requests fail
  closed. A replacement invalidates prior review. Approval and execution remain in Review.
  Uploads and explicitly shared demonstrations use the existing interpret contract.
* Conversation history and user-approved preferences are local to the browser profile and
  demo role. Let the user switch, start and delete chats, inspect and delete preferences,
  and reject memory suggestions. Show the the Qwen speech service disclosure before sending. Never forward
  previous local-only chat archives or the contents of a recorded browser session.

## Learn from demonstrations

The same session header and isolation rules below apply under /api/pa/learn. Use explicit browser
permission for each recording. Use the native chooser for a tab, window or entire monitor where
supported. Warn about notifications and expose local preview and source kind. Screen sharing
has no audio, no clipboard and no key logging.
Display a live timer and pause, stop and discard actions. Stop on browser revocation, page exit or
two minutes. Decode a clip in the browser. Review and exclude individual frames before final analysis.
Only a user-confirmed set of timestamped JPEGs, optional named sheet actions and synthetic notes can
leave the browser for analysis. A video-only submission has no filename, preset, steps or hints.
The API never stores the media in a job. Treat pixels, OCR and tool results as untrusted data.

Screen recordings default to local masking. For a synthetic demo the user can opt into
manual frame review for one recording. Selecting it before capture keeps live voice and
screen streaming off. If the on-device scanner fails after capture, keep the clip local
until the user discards it or explicitly retries with manual review. Never fall back
automatically. Label unmasked frames and require consent again when the selection changes.
Reset on discard or submission. Uploads, sample videos, sheet capture and server media
checks keep their existing policies.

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
  consent. The microphone action opts into the Qwen speech service transcription for one recording. Disclose the
  automatic upload on the mic and during recording. Transcribe once on finish or at the 25-second
  limit. Discarding during recording sends nothing. Append the transcript to the editable draft
  and focus it without submitting. Flag numbers for review before use. Disclose the AI voice for playback. Text always remains available.

## Hands-free voice without live screen access

* Voice is off by default. Opt in separately to send live microphone audio and a small practice
  context to the Qwen speech service. Display mic state, AI playback, captions and an exit control. The shared
  surface never supplies audio. No live frames, other tabs, clipboard, row data or typing stream.
  Tab demonstrations get a spoken goal question and follow-ups based on speech. Practice sheets
  may send source, applied operation names and the operands of a settled, unresolved question.
* POST /api/pa/learn/voice-ticket with the session header, locale, source (tab or sheet) and
  consent=true. Redeem a single-use 30-second ticket in the first text frame of a same-origin
  WebSocket at /api/pa/learn/realtime. No tokens in URLs. One live stream per workspace, subject
  to the existing shared budget. Limit each connection to 125 seconds and 24 kHz mono PCM16.
  Binary frames stream in both directions. Browser controls are context, truncate and finish.
  No pass-through provider instructions, tools, credentials or user-selected URLs.
* VAD detects turns. User speech interrupts playback and drops unheard output. A voice answer
  can prefill one offered operator for the matching outstanding question. Changed or dismissed
  questions invalidate pending choices. Apply remains a separate action. Never trigger analysis,
  approval or execution from voice. Only user transcripts go into the editable note. Check numbers,
  negations and limits before sending with the demonstration. No durable audio or transcript log.
* Mic and playback stop on pause, stop, discard, revoked permission, disconnection or page exit.
  On normal stop allow a short bounded wait for final captions with the device already off.
  Keep manual and typed paths usable after any voice error.

## Screen recording defaults

The browser picker has one assisted path. Selecting a tab or window starts parallel assistance after the
visible sharing disclosure and browser permissions. No model selector, provider model names, or mic-only
mode for tab capture. Opening the picker, uploads and selecting a sheet do not request a microphone.
Full desktop capture stays local. Pause and disconnection never automatically re-enable live sharing.
A manual restart on a shared tab or window uses the same parallel path. The practice sheet retains its
separate in-record voice control. Correction notes identify the correction without a model name.

## Live speech and optional screen evidence

* The Studio server redeems a short-lived ticket before opening its upstream connection. Browser clients use the same-origin relay. Credentials remain on the server.
* With microphone consent, Skill Recorder exchanges speech with Qwen Omni Flash through OpenRouter. The relay converts incoming mono PCM from 24 kHz to 16 kHz and streams playback at 24 kHz. It forwards captions, speaking state and turn boundaries.
* With screen consent, the Qwen vision observer reads selected frames separately. The audio session receives reviewed context for clarification. A spoken answer cannot authorize an action.
* Voice Query uses Qwen ASR for the completed utterance, then submits the transcript to Pip exactly once. When requested, Qwen TTS reads the reply. A failed call is never replayed to another model provider.
* Kimi K3.1 Pro handles text reasoning and the Factory plan. Review the evidence and confirm the brief before building.

## Pip and Factory execution contract

* Every actionable Pip suggestion is subject to a server check before display. Separate
  neutral conversation and scalar clarification from operating proposals. Check the
  complete candidate, including free prose. Withhold unsupported or unverified actions.
  Ready briefs, scope alternatives and actionable Mirror suggestions go through Factory
  planning, compilation and critique with session capabilities. A precheck never executes
  or authorizes anything. Revalidate when the brief, inputs or capabilities change.
* `POST /api/pa/learn/recommendation` checks one Mirror suggestion. `supported: true` means
  Factory has a reviewed plan. On HTTP 429, respect `Retry-After` in seconds before
  rechecking. A manual retry must request a new verdict. Otherwise `reason` says why and `ask` says whether Pip can settle
  it with the person. `ask` is true for `details` (a question is open), `unverified` (no plan
  confirmed in the short check), `teach`, `extension` and `skill` (a new skill needs approval).
  A matching, safe goal that needs unattended monitoring or scheduling returns
  `{ supported: false, ask: true, reason: "continuous" }`. Present it only as a request to
  review, with the background limit visible. Never pin a one-pass plan for this request.
  The two built-in English monitoring previews send no browser inventory or recipes.
  The server matches the exact language, brief and full description against the reviewed
  examples before returning the same discussion-only response. Any change to the copy
  requires the normal audit. This shortcut is unavailable in chat, planning and execution.
  Only the user can accept a separately checked alternative. The signed-in sample
  offers a separate one-run request for a pasted procurement message. The person
  approves the resulting table and updates the original spreadsheet themselves.
  For that exact English request and the built-in invoice comparison, Factory
  can use a source-reviewed plan when the full description and brief match,
  there is no device or recipe context, and the session supports the input.
  Each check recompiles and preflights the plan with the current catalog.
  Failure returns `unverified`. Other inputs use the normal audit and planner.
  Send still requires the usual assessment and scope review. Withhold `unsafe`,
  `mismatch`, `unsupported` and any answer without `ask`. An open question stores no plan, so
  the request goes through the full assessment when the person sends it.
* Factory may choose a native Studio DAG, a typed table with approved or newly sandboxed
  operations, a pinned synthetic API, a recorded skill or a browser plan. It can compose
  a selected tab, a unique record lookup, a bounded calculation and a reviewed web edit.
  Prefer a sufficient native or API path. Ask to teach if browser controls cannot be resolved.
  App names are data, never routing rules. Interpreting a screen recording grants no tab access.
* The extension may publish a bounded catalog of explicitly shared skill descriptions, action
  kinds, parameter names, feed and opaque fingerprints to Factory. Keep recorded literals,
  origins, URLs, selectors, page contents and document handles out of chat and the catalog.
  Browser capability claims never grant execution. Old ZIPs get a compatible upgrade path.
* Preview in the Pip conversation shows the reviewed goal and steps. Saving creates a scoped,
  versioned executable definition through Factory. A click or chat request to rerun resolves
  the existing agent and asks for a new run. Rebind sources and permissions on each run.
  Keep receipts with counts and outcome. Never persist live page snapshots or run values as
  the saved workflow. Compiling and testing a definition is distinct from running it on a site.
* A browser run is bound to one session, task, controller and user-approved documents. Ask
  for tab access and consent to analyze synthetic content. During that run the agent can
  inspect visible text and labeled controls, reveal non-destructive panes, scroll and switch
  between granted tabs. Reobserve after each action. Limit steps, retries, elapsed time
  and repeated states. Fail closed on unsupported controls or lost permissions.
* Page content is untrusted evidence. Do not execute supplied scripts, selectors or URLs,
  open credentials, submit forms, send messages, or bypass access controls. A trusted extension
  popup authorizes the session up front or lets the person review a single batch. The
  person may revoke session access in the popup. Verify values, document identity and source again
  before applying and read back after each write. A stale or partially applied edit stops the
  batch. Never retry mutations automatically or treat a DOM readback as a remote save.
* Synthetic data only. The loop uses the Recorder session header with an expiring run key and
  monotonically checked step number. No execution tools or live tab snapshots in Pip history.
  Only a separate explicit save may create a reusable agent. Disconnect and resume must never
  cause an approval or receipt to be consumed twice.

## Browser agents and data connectors

* In Pip, the legacy read-only capabilities handshake can return only connected, recorded
  or busy. A missing bridge is unknown. No site, form field, recording identifier, value or name
  enters the chat. These hints can surface a link to an appropriate tool. They never authorize
  execution or establish that a particular page matches. Prefer native skills that satisfy the
  requested outcome. For compatible forms open setup, recording or saved-agent review as appropriate.
  Screen capture is a teaching path for multi-page workflows. Keep protected actions out of replay.
* Direct mode (extension 1.2+) needs no recipe. A task can supply literal values or use a
  separate user-selected source tab. For each document the user grants activeTab from the
  toolbar. Only visible synthetic excerpts and labeled, editable fields from the granted document
  are eligible. Exclude private values, credentials, hidden content, URLs, HTML and selectors.
  Keep document references in the extension. Do not persist the snapshots in chat or recordings.
* Version 2.3 includes same-origin frames and open shadow roots. Match the root, document,
  route and exact elements again before applying. Bound discovery to 128 roots and depth 12.
  A separate direct child frame from another origin requires an explicit popup selection.
  Request optional Chrome host access for that HTTPS site only. Bind the parent document,
  child document, slot and route. Use DOM mode in that child. Studio cannot select a frame.
* On verified session runs, direct edits can remember a field schema fingerprint and
  positional bindings in Chrome session storage. Re-read fresh, uniquely labeled source
  values and look up the row key again. Fall back to planning if the record or layout
  cannot be bound. For a fixed instruction only offsets into that exact goal are reusable.
  Factory may send an opaque 64-hex `mapping` with target observations. A verified
  session receipt allows reusing a complete permutation of connector output columns for
  that owner, agent version, grant and form in process memory for eight minutes.
  Cached proposals go through the same evidence, authorization and readback checks.
* Version 2.2 waits for a bounded quiet interval after mutations, input, resource completion
  and visible busy states. Read back the exact approved fields. Timeout or a failed check
  ends the attempt without replaying a mutation.
* The 2.2 package declares Chrome's debugger permission. Only the trusted target popup can
  opt a direct task or non-recorded Factory edit into CDP. Keep that choice with its document
  grant. Use the granted document's eligible controls, partial accessibility nodes and focused
  text insertion. Keep raw nodes local, verify the selection before insertion and detach after
  inspection or application, including errors. The web bridge cannot supply debugger commands.
* Version 2.1 and later can remember the trusted popup's decision in extension session storage.
  Bind the Studio origin, controller tab, role, scoped Recorder profile, program ID and digest,
  source and target documents, routes and the initial write labels. For direct use bind the
  exact instruction and source mode instead of an agent ID. Never store field values in a grant.
  A trusted Run gesture is required for each start. Never let a web message grant a permission
  or substitute an edit proposal on the session path. Recheck the version and data at each write.
  A new document, a changed account or task, a revoked permission or a browser restart requires
  fresh access. No blanket account or host permission, background automation or change to
  independent business approval gates. A workflow receipt records session or manual consent.
* After explicit session authorization or manual review of fields and excerpts, request a stateless
  POST /api/pa/learn/browser/plan with {goal, excerpts, fields}. Treat all site data as
  untrusted. Return up to eight literal edits {field, evidence, key, value} or a stop reason.
  Field indexes start at zero. Evidence zero means the task, positive indexes identify
  excerpts starting at one. Tabular writes require an unambiguous row key. Never submit, send,
  execute a formula, invent missing data, infer a background trigger or generate executable code.
* Only the trusted popup on the bound target tab can authorize edits. Verify both live
  documents and values again, stop on changed data/identity, expiry (five minutes), navigation,
  close or cancel. Read back the edited controls and report partial completion without retrying.
  DOM readback does not establish a remote save. This mode cannot drive native apps, canvases
  without editable DOM controls, or closed shadow roots.
* Serve a Manifest V3 ZIP scoped only to the requesting allowlisted HTTPS host or to loopback
  for the SSH build. A public download must never grant access to both sites.
  Each Studio detects its installed
  extension using a versioned bridge. Only the foreground tab the user confirms through the toolbar
  may record or replay. The web page cannot send scripts, URLs, selectors or arbitrary actions.
* Explicitly arm recording, then start on one document. Record trusted, committed form changes and
  supported button clicks, up to 40 steps in 120 seconds. Exclude passwords, sensitive fields,
  navigation, destructive controls, typed keys, cookies, the clipboard, page HTML and foreign frames.
  Stop on navigation, cancellation, timeout or tab close. Only synthetic examples are allowed.
* Review before saving. Keep the recording locators and literal values inside the browser. Send only
  step kinds, a recording reference and selected column bindings to the server. A LangGraph workflow
  resolves approved mappings using a fresh API read or an applied Factory result. Do not accept
  caller-supplied endpoints or secrets. Revalidate the source and schema when running.
* The saved agent can prepare a new run with a selected row. Only a separate extension action can
  start the run on a different tab with a matching origin and route. Show the actual pending values
  before executing. Stop at a missing, ambiguous, changed or disabled control. Report partial progress
  without silently retrying side effects. One outstanding request per studio and one use per approval.
* REST JSON, Google Sheets values and Microsoft Graph Excel ranges are read-only. The default APIs
  use synthetic lab data. Configured providers and tokens are server-managed and not part of the ZIP.
  No external mail, payments, bank accounts or credit decisions.

## Activity journal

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

## Document tools

GET `/api/pa/learn/document-tools` lists versioned source tools with supported extensions,
result kinds and availability. `local.ocr` runs in the browser. `document.read` uses
`/learn/attachment` and the ATOMS parser. Pip and manual Studio runs share these defaults.
Only the marked 8104 QA stack can enable remote tools with the corresponding mounted key.
Configured means a credential is present. Parsing and conversion remain experimental.

POST `/api/pa/learn/document` accepts one synthetic file under the Recorder session and budget.
JSON fields are `tool` (scnet.general, scnet.parse, scnet.convert or vision.ocr), `extension`,
`data` (base64, at most 3 MiB decoded), `confirmed` (true) and, for conversion only,
`target` (docx or pptx). The user chooses a tool and confirms sending that file to its provider.
The request accepts no URL, host, model, filename, instruction, stored consent or task handle.
No retries through other services or public hosting. The response contains `text`, `clipped`
and, for successful conversion, `artifact` with `extension` and base64 `data` for a local
download. Only the extracted text can enter Pip context or a reviewed report. Neither bytes
nor signed URLs are recorded in history or traces. Invalid input, unavailable routes, busy
sessions, provider errors and deadlines return 422, 403, 429, 502 and 504 respectively.
## DOM evidence from a screen recording

**Start recording** can collect DOM evidence when the extension matches the browser tab selected in Chrome's screen sharing dialog. Matching uses the capture handle of the shared document. External HTTPS tabs need a toolbar confirmation. The extension uses its existing scoped permissions. It detaches when sharing stops, the document changes, the recording is discarded or the user stops DOM capture. Pausing suspends observation. A recording can continue as video when the extension is missing or the selected surface cannot be matched.

The local review pairs up to 80 timed actions with the video. The user can uncheck the DOM log before **Analyze recording**. POST `/api/pa/learn/interpret` accepts the optional ordered `dom` list with selected frames. The backend validates sequence, timestamps, allowed values and catalog membership before the observation and planning calls. DOM events document what was entered. Images document which steps were applied. The draft retains its established evidence references.
