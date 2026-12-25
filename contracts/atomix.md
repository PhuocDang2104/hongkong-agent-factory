# ATOMS virtual office v1

## ACB infrastructure scenario

The demo uses shared, prefilled test accounts. Use synthetic inputs only. Anyone signed in to the same account can see its saved agents, Query messages, skills, drafts and results. This is not bank authentication.

### Shared Studio contract

The public deployment alone mounts the Studio writer. Sign in via POST `/api/v1/studio/login` with JSON username and password. The server binds a random HttpOnly cookie to an account for 12 hours. A tab sends its employee name in `X-Atoms-Account`. A missing, revoked or mismatched cookie yields 401. POST `/api/v1/studio/logout` revokes it. Require same-origin JS requests with `X-Atoms-Client: studio`. Browser tests opt into a separate expiring namespace with a random UUID in `X-Atoms-Sandbox` at login. No demo route reaches the Enterprise console.

GET `/api/v1/studio/workspace` returns the account revision, items by key and the last 15 execution receipts per desk. With `?since=N`, return 204 when unchanged. PUT to the same URL accepts a UUID mutation ID, base revision, changed items and optional receipts. One PostgreSQL transaction locks the workspace, rejects stale writes with 409 and appends receipts once. Retry the same mutation on uncertain delivery. The client refreshes after conflicts and retries independent edits only. A browser acknowledges a run after commit. The Canvas Run action uses the visible draft without applying it or starting downstream jobs. Desk Run uses the applied graph and its configured handoffs. Build checkpoints remain separate.

#### Google sign-in

Google confirms a person. It does not create an account or a private workspace. A verified sign-in receives the same 12-hour cookie as the procurement demo account and opens the same shared data. The route exists only when `ATOMS_GOOGLE_CLIENT_ID` is set for the API.

- GET `/api/v1/studio/google` returns `{clientId, nonce}` and binds the nonce to the browser with an HttpOnly cookie for one hour. It returns 404 when Google is off.
- POST `/api/v1/studio/google` accepts `{credential}` from Google's button. The server checks Google's signature, issuer, audience, expiry and the browser nonce. It returns `{username, name}`, sets the session cookie and clears the nonce. Invalid or repeated attempts return 401. Unreachable Google keys return 503.

The server stores no Google ID, name or email. The tab keeps the display name in `atoms.google.name` until sign-out. Only `/login` on the public image may load `https://accounts.google.com/gsi/`. The private and Enterprise images keep the original policy.

#### Mirror suggestions

In public Studio, Assistant sits between Agents and Skills. Selecting Assistant opens Write a Prompt. Proactive Suggestions shows one-way messages from Pip immediately. The built-in sample supplies fictional workbook, sheet and column names, with a separate example for each message. It does not read extension activity or request analysis. The former Mirror sample link opens suggestions directly. The direct extension review link remains available outside the navigation rail.

Every proactive message includes **Automate this task**. Only recommendations with a `create` decision and a nonblank draft appear in Assistant. The button opens the editable draft. Switching modes preserves unsent text. Only Send submits it.

The Assistant navigation button, Proactive Suggestions and the grouped Pip notification share read state. Opening the suggestions or selecting Mark all read clears both blue dots. Opening the bell or Write a Prompt leaves them unchanged. Demo read state is scoped to the employee and persists across reloads and language changes. The examples describe automatic source updates and duplicate checks without requiring pasted input. They use no live Zalo or Excel connection.

For explicit reviews, the message is the `reason` and `human` text from the response, already in the requested language. **Why this suggestion?** lists only the counted steps and field types. The sample keeps its own wording and names its fictional files. Counts refer to the analyzed snapshot. Extension sessions never use fictional locations. Studio keeps the results in memory and discards them when the session is cleared or replaced. Deferred observations stay in the review.

POST `/api/v1/studio/mirror` is an opt-in, authenticated, read-only analysis of a single synthetic session. The client sends `{lang, reviewed:true, steps, tabs, errors, sites, apps, patterns, switches, turn?}` only when the person requests analysis. Use `vi` or `en`. `turn` (0–99, default 0) is the number of earlier analyses in this tab. It only varies the wording. Site counts must add up to the step count (up to 20,000). App durations are minutes rounded to a tenth. At most six repeated patterns carry `{steps, count, cases, fields?}`. At most five switches carry `{between, count}`. The server accepts only fixed service, operation, application and field codes. Extra properties or inconsistent aggregates return 422. Never send recent activity, timestamps, URLs, tab identifiers, case codes, screenshots, clipboard data, field values or account details as part of the report.

The server numbers the evidence in request order (`P1` for the first pattern, `S1` for the first switch). The product and business advisor can rank, select or defer supported tasks. It has no tools, workspace data or write access. Switching alone cannot establish that specific data was transferred. The response is `{source:"ai"|"rules", model:string|null, suggestions:[{evidence:string[], action:"extract"|"tracker"|"wait", decision:"create"|"wait", title, reason, human, prompt}]}` with up to three suggestions. The editable prompt is empty for a deferred task. No repeated evidence returns an empty list without a model call. A busy, invalid or unavailable model returns clearly identified rules with a null model. The endpoint persists neither input nor analysis. A separate user action can send a reviewed prompt into the shared Studio workflow.

The server owns the wording. One response covers each kind of work (messages, email, invoices, records, register) at most once. Two suggestions never open with the same word or share more than a third of their three-word runs in the title, reason or human text. The model proposes these three texts and writes `{count}` where the recorded number belongs. Text with any other figure, a link, markup or a service code is rejected with its pick. Text that echoes an earlier suggestion is replaced by [fixed copy](../backend/src/factory/application/services/mirror_copy.py).

`prompt` is never model text. The server builds it from the evidence as a complete request with the manual steps in order, source, destination and own rules, the numbered agent steps, the expected result and the failure cases. It names only the places, steps and field types that were counted. Mirror does not record addresses or column names, so links, file names, columns and rules read `not given yet, please ask me` for Pip to ask about. A copied sequence is offered as a table only when it ends in a table or an unrecognised web page. A register is offered only for typed entries. A prompt is at most 3,000 characters, inside the 4,000-character limit of a Pip message.

#### Canvas changes and deletion

A standalone PUT workspace mutation may carry `deleteDesk` with a single desk ID, empty items and no runs. Confirm the exact agent name and scope in the UI first. The server validates the base revision and ownership, removes its session, graph, schedule, inputs and receipts, unlinks handoffs and stores a read-only `deleted:<id>` marker. Only the internal outbox audit survives a Tracker deletion. Old tabs must refresh before another change, and deleted IDs cannot be reused. An in-flight reviewer must finish or decline before removal.

Workflow Assistant can request typed edits to the current draft through POST `/studio/assist`. The model has no direct write or delivery capability. Validate targets, connections and the original draft before committing an edit. Proactive mode is opt-in. It uses local Canvas events to offer a change and waits for a user action before applying it. It never records a screen, submits a run or approves a task.

Tracker has independent HITL attachments on Status sheet (`reviewSheet`, default true), Gmail drafts (`reviewDraft`, default true) and Send (`verifySend`, default false). Removing an attachment never creates one elsewhere. Without the additional sheet checkpoint, the user approves the sheet during preview. Scheduled runs still stop for sheet review. Every internal delivery requires a locked, individually approved message and a separate manual Send, including when neither mail step has a HITL attachment. With both attachments, require explicit delivery release too. No external mail.

Any node can be deleted from an editable draft. A secondary click opens editing actions. A primary click never opens a configuration panel. Runtime results, explicit target picking and active approvals keep their normal controls. Supplier drafts persist deleted required inputs or incomplete pairs as `removed` IDs and exclude their edges. These drafts cannot preview or run until the required topology is complete. The active run and its permissions are independent of draft history.

A draft edit can change topology and positions in one workspace mutation. Undo and redo restore just the draft, excluding approvals, execution data, schedules and messages. Invalidate history after a conflicting remote edit, and keep approval decisions out of the keyboard shortcut path.

Shared items cover sessions with revisions and Query history, workflow drafts, operations, layout, recipes, sets and hosted tool entries. The key `rows:<agent>:<version>` refers to a completed version in the same account. Each row must match the number of fields plus a result column for calculators. The optional URL profile selects the cookie to validate when opening a link in a new tab. Personal assistant, unsent text, device preferences and offline HTML tools stay local. Guests and standalone installations retain device storage. Legacy browser work is never uploaded without explicit import.
GET `/api/v1/office?workspace=acb` adds a public read-only `bank` projection, grouped by record type.
Every row has a stable code. Amounts are integer VND, dates ISO, and times use Asia/Ho_Chi_Minh.
GET `/api/v1/acb/documents/{code}.{pdf|docx}` serves only published synthetic policy attachments.
Guests keep Industry Radar. The employee starts with procurement, banking news and AI signals.
Employee work is shared by account. Personal assistant history stays on the device.
For each manual or scheduled news run the browser reads GET `/api/v1/acb/feeds/banking.rss`
or GET `/api/v1/acb/feeds/signals.html` on the same origin. These two publications expose only
the dated synthetic edition. RSS items carry the source code as guid. HTML articles carry it as
data-code, alongside channel, visibility and permission. A local text override bypasses the fetch.
Source failure leaves prior receipts intact. No external collection, bank access, payment or mail.
The private knowledge worker independently indexes the same edition under its existing scoped identity.
No public route reads its database, graph, objects, documents or user history.

### Employee editions

GET `/api/v1/office?workspace=acb&role=atm` or `role=compliance` selects a synthetic
public projection. Omitting role selects procurement and preserves existing local data.
Reject unknown ACB roles. Each projection includes one profile, the role's procedures,
and its own registers. Unrelated base arrays are empty. This selector grants no authority.
Three accounts separate their workflows, schedules and results.
No report can initiate a settlement, change a grant, close a finding or contact a customer.
Each finding is a reference for human review at the edition date. Knowledge ingestion
uses separate immutable sources and read grants for the two additional role libraries.

## Sovereign workspace

ATOMS expands to Agentic Tool Operations & Manufacturing for Sovereignty. The first section after the tour describes bank control over data, infrastructure, AI and software. The public simulation and the private VPC or on-premises installation use separate origins, containers, credentials and volumes. Private clients disable browser speech services and external meeting links. Both installations use synthetic data.

The VNPT group in Skills/Tools and Query uses the same versioned skill set format and canvas inspector. Sample audio transcripts, OCR text, document fields, summaries, vnSocial topics and sentiment are deterministic previews. They do not authorize a provider call. A VNPT input supplies its own sample rows. SmartBot inbound accepts sample messages on a selected channel. Reply and notification nodes format local output for the chosen channel. Facebook, Zalo, Viber and Telegram are channel names, never destinations for an outbound request in the demo.

SmartBOT RAG takes one question per row. Its local preview retrieves only from the current desk’s policy edition and the TF-1041 sample. A unique match returns a passage with a source ID. Missing or ambiguous evidence prompts the user for a document ID. The step is excluded from rules-only workflows. The Enterprise registry declares `vnpt.smartbotRag@1` as a fixture with zero remote quota. It grants no provider or compiler permissions.

Only the personal assistant asks for a SmartBot intent. The classifier receives one prompt and returns one allowlisted intent. The assistant owns responses, history and routing. There is no reply text, tool execution or session selection in the classification contract. The demo uses a local classifier. A private adapter can supply the label after explicit configuration. A timeout, unknown label or unavailable service keeps the local path. Query builds and per-workflow help never invoke the classifier.

## Public tour and workspace access

The public root opens the English ATOMS agent tour with a Vietnamese language switch. The tour covers connected services, permitted activity and screen context, a proactive suggestion, prompt confirmation, Skill Recorder, workflow settings, an agent preview and the four pillars of sovereignty. In Step 01, **View workflow** reveals the prompt on the same laptop. **Yes, preview** shows how to teach an agent by example. The two Skill Recorder controls are illustrations. Scroll, use the keyboard or choose Step 02 to see workflow settings. The page keeps edits in memory, requests no device permissions and never submits prompts or schedules a real job.

The public tour has a single **Open Factory** link in the header. It opens the same bilingual sign-in form as the links on the agent card and at the end of the tour. The form accepts both `/login` and `/login/`. The tour and the form carry Vietnamese through `?lang=vi`. English is the default. The sign-in form prefills the procurement demo credentials and has no role picker. Backtests can use `/login?role=atm` or `/login?role=compliance` to prefill the other accounts. The role parameter never signs anyone in. The provider separator follows **Sign in**. The public form has no guest link. Successful sign-in opens `/?view=agents&intro=1`. The workspace consumes the intro flag once. With motion enabled, the camera pulls back from the entrance to frame the tower, then flies to the Agents desks. Reduced motion skips the flight. The decorative canvas respects reduced motion, and the form works without WebGL. Validation messages appear below the password without moving the controls. **Sign in with Microsoft** is disabled and marked **Coming soon**. **Sign in with Google** works on the two public origins through [Google sign-in](#google-sign-in). Elsewhere it stays disabled and loads no provider SDK.

The private root and private login retain the three-chapter office tour. Both tours support keyboard navigation, a fallback without WebGL and reduced motion. Sign-in uses an explicitly identified synthetic demo account. Private demo identity stays in the current tab. Public employee tabs also require the server session described above. Sign-out returns to the home page and leaves browser-owned builds intact. Public preview links to Building, Canvas, Agents and saved tools continue to work independently of sign-in. The landing page and workspace stay on the current origin.

## Voice interaction

Chat Live uses the same command paths as typed input in Query and the assistant for one workflow. Listening requires an explicit microphone action. Interim recognition is a preview. Only finalized turns enter the current conversation. Browser recognition may use an online service. Browser speech playback can be muted. Ending a call, changing context or closing a panel stops audio and invalidates stale callbacks. Text remains available without voice support. Chat Live does not use the private VNPT gateway.

## VNPT file input

Query opens a separate file review dialog. The public server reports both recognition services disabled at `GET /api/vnpt/capabilities`. It does not accept files. With the [private proxy](../docs/vnpt-ai.md), an explicit confirmation sends one synthetic file for transcription or OCR. The user reviews the returned text before adding it to the current draft. GoMeet opens in another tab without passing any case or session data.

## Reviewed input reports

In signed-in public Studio, imageInput and textInput collect fresh synthetic input on manual Run. Image OCR uses the self-hosted Vietnamese and English language packs in a dedicated browser worker. Images and files never enter the API. Users can correct text before explicitly requesting extraction. No background schedules or handoffs for these workflows.

POST /api/v1/studio/report accepts the active desk, built version, language and at most 6,000 reviewed characters. It uses the authenticated account and current field definitions. Only masked synthetic text and the report specification go to the configured OpenAI document model. No tools or external actions are available. A tableReport returns a short summary and up to 20 rows of source-backed cells. Unavailable models, invalid evidence and stale versions fail closed. The normal workspace mutation saves the derived report and short excerpts in Activity or a manual review checkpoint, never the input file or a raw input field. Review controls release of the report, not the initial model request. Query never receives execution rows.

## Workflow editor

Archive opens the 3D Agentic Factory and groups Workers and Activity above Settings. Activity shows the selected agent’s executions as timestamped receipts. Each card expands to show the recorded input or trigger and outcome. Build events remain available in the factory and worker details. The contextual workspace drawer can still open either view directly. Skills/Tools and Query share the skill catalog and saved recipes. A reusable set records a selection for a later build. Editing the library does not rewrite tools already created.

The public links `/?view=skills` and `/?view=agents&mode=2d` load without starting WebGL. `/?view=archive` opens the factory floor. The building has no separate lobby button. Existing `/?view=lobby` links still frame the entrance. Escape from the Agents floor returns to the tower.

The floating VNPT AI mark opens the same right-aligned, full-height personal assistant. Its header groups the VNPT AI logo with the assistant name at the left. Its local conversations have their own identifiers, draft and browser storage, separate from Query sessions, agent history and workflow help. Opening, sending, switching and deleting personal chats never starts a build, selects a desk or changes a Query draft. This demo uses local responses and synthetic text. It has no access to files, provider services or the private console.

The default workspace opens at the building entrance. In public Factory, login and each press of the ATOMS wordmark show the tower and fly once to the 3D Agents floor. The wordmark reuses the current scene. Reduced motion opens the desks immediately. Agents and `/?view=agents` open the 3D desk floor directly. Only Archive opens the lower production floor. The 3D/2D switch stays at the top left of the Agents workspace and keeps its size when the view changes. In 2D, the menu beside it selects Canvas (cards), Table or Graph. In 3D, the switch floats over the desk floor. The header holds search, VN/EN, notifications, display controls and New Agent. Recent builds and run receipts link to their activity or desk. The read marker is scoped to the employee.

On the main public demo, New Agent starts a [Pip conversation](recorder.md#pa-and-query-on-the-public-demo-and-isolated-studio-test-build). Create agent sends the reviewed brief to Factory and moves the chat alongside Canvas. Watch demo opens the interactive invoice exercise. Skill Recorder stays inside Studio. Builds without Pip open a fresh Query beside Canvas. Pip continues the conversation in the selected project. A new session asks for a goal. The factory routes rule-based tasks and simulated analysis automatically. The Agents group covers every user-built automation. Workers lists the factory team by role. A factory worker has a fixed role. Selection focuses the camera and shows a read-only diagram of the input, role and deliverable. Search and Archive expose the same profile. Only deployed desk agents have a workflow editor. The first build in a session connects that canvas to its desk. Direct Canvas navigation stays independent of WebGL. Opening a desk from the directory or its 3D robot shows its workflow with the side panel closed. Back returns to the previous directory view. The Pip button opens chat and activity for the selected agent. Each agent has a single chat thread for questions, graph edits and revisions. The results panel offers publication after a test. The sample desk runs the built-in Industry Radar graph until another graph is applied. Detaching restores the built-in graph. Radar keeps its previous local draft key. Factory workers have no editable drafts. Their profiles read the selected assignment without changing checkpoints. Desk previews start from the configured operation. Publishing a desk graph explicitly attaches its transformations to future manual and scheduled runs.

The factory chooses deterministic steps for record keeping, calculations, filtering and other fixed rules. Requests for analysis and synthesis can use simulated language-model skills. Explicit rules-only desk sessions exclude model skills. Desk drafts created with the older analysis template migrate to rule-based parsing. The editor, publication and execution paths reject model skills in worker graphs.

Each workflow is a directed acyclic graph of local skills with one output. Execution requires all nodes to be connected to that output. Edits and runs never submit prompts, contact social accounts or invoke hosted models. Social feeds, image annotations and model responses use synthetic fixtures and deterministic local rules. The preview shows per-node results before publication.

Skills and tools share one catalog. Each entry explains its purpose and how to use it in plain Vietnamese and English. VNPT entries keep their original localized names and display the VNPT AI mark with their function icon. Search also accepts the original skill names. Each skill can be used in Query or added to a new or existing set. The set editor orders and saves up to 16 skills. Customization starts collapsed. Built-ins remain immutable. A named copy can retain the original operation and apply explicit local transformations to its output.

The Skills library accepts a description and produces a bounded recipe of supported text transformations. Recipes are shared within a signed-in employee account. Guest recipes stay in that browser. Inserted nodes retain a copy for preview, publication and scheduled runs. Neither descriptions nor results are evaluated as executable code.

## Agents and workers

Each new session gets a desk when its first build starts. Desks fill by assignment time, with the sample first, in bays of fifteen. Moving an agent changes its physical desk number. Dropping it onto an occupied desk swaps the two positions. Layout is saved by session ID in the account or guest workspace, independently of schedules and history. The east racks show the public office snapshot and browser runtime respectively. No infrastructure credentials or private database details are available. Legacy single-version tools named Purchase requests or Industry news digest without an assignment timestamp remain in the directory. Their schedules pause until Restore desk or a new build reactivates them. A revision reuses its desk. The latest successful revision remains executable while a replacement builds or fails. The factory team, pedestrians and deployed agents have separate identities.

The workspace stores desk configuration and recent receipts separately from tool sessions. Manual runs and schedules use the same local executor. A run either commits the complete chain with its outputs and next deadline or leaves all desks unchanged. Each call forwards filtered text to at most one successor. A path may visit up to eight distinct ready desks. Saving a configuration validates the graph and checks its edit revision. Data stays local and must be synthetic.

Scheduling is opt-in. Intervals use elapsed time and daily runs use the browser’s local clock. An open page checks deadlines and coalesces missed intervals into one run after resuming. Closing the last tab suspends execution. No server worker or remote feed is provisioned. The downloaded HTML contains the tool only, without the scheduler or agent history.

The standalone build imports a synthetic sample with a browser clock. The separate API-backed build reads the public office data at `GET /api/v1/office`. The resource is an intentionally public, read-only software team simulation. It has no access to trade workflows, private accounts, messages, approvals or provider keys. Only the separate Studio routes accept writes. Existing identity checks apply unchanged on the private console.

The JSON object has `schema_version` 1, `project` (title), `started` and `now` (UTC epoch seconds from PostgreSQL), `duration` (seconds per loop), `rooms`, `agents` and `tasks`. A room has an id, name and responsibility. An agent has an id, name, role and room id. Every task has an id, agent id, title, artifact name, detail, start and end in seconds from cycle start. IDs are stable lowercase English strings. Times satisfy 0 ≤ start < end ≤ duration. A task is queued before start, in progress from start up to end, then complete. Each agent owns one task per cycle. Activity is the ordered sequence of starts and completions. The five departments are Product & Business, Solution Architecture, Software Engineering, Quality & Risk and Platform Operations. The server publishes a sample purchase request project. Its historic artifact property is retained for wire compatibility.

Clients use one clock for all views. The demo advances automatically and wraps at the cycle duration. Camera movement, reduced motion and inspection leave the simulation clock unchanged. On a failed refresh clients mark the last snapshot offline. Missing data or failed database access returns 503 with no internal error text. Apart from the Studio routes and the capabilities resource above, requests to other API paths return 404 and unsupported methods on the public resource return 405. No credentials, user input, external actions or customer content enter this simulation.

## Agentic Factory workspace

The five departments have stable keys `product`, `architecture`, `engineering`, `quality` and `operations`. Every published person maps to exactly one desk and one task. The database-backed build shares a single polling loop and uses the server clock. The standalone frontend reads the bundled sample and uses the browser clock. Direct navigation to `/?view=canvas` defers the 3D renderer and district assets until the user enters 3D.

Archive keeps the Agentic Factory, Workers and Activity tabs together at the top left. The tab bar keeps its size and position when switching views or scrolling. Workers and Activity show the session and version selectors below the tabs.

On page load the workspace selects the bundled Industry Radar demo. Opening the archived factory preserves the selected session. Locating a factory worker focuses its desk and keeps the worker details open on wide screens. The same 3D scene animates the camera between floors. Reduced motion changes floors immediately. Street pedestrians are scenery. The ten factory workers each identify one role and one checkpoint. Each department uses one species across 3D, portraits, search and the tour. Product uses foxes, Architecture owls, Engineering cats, Quality raccoons and Operations a penguin. Each worker has an individual coat color and a name. User-created agents retain separate robot avatars.

Each employee workspace or guest browser owns a list of sessions. A session has a kind (agent or worker, defaulting to agent for older sessions), an opaque id, a thread of user and assistant messages, and revisions. A revision records its request, creation time, tool definition, ordered checkpoints with timestamps, and optional build error. A definition contains a title, layout, fields with types, color and a set of supported modules. A new request or edit appends a revision. Asking a question leaves the tool unchanged. Changing sessions or selecting an earlier revision scopes every view, including downloads. Personal build checkpoints record actual local assembly and validation steps performed in the page. Interruption leaves the previous successful version available.

New Agent in Pip-enabled Studio accepts a conversation before the first version exists. Create agent opens its project on Canvas with Pip at the right. A Factory-backed Studio revision carries its tested graph and digest. The Studio runtime uses this graph until an edited workflow is applied. Other entry points can use POST /api/v1/studio/assist with mode discover. It reads the selected thread, masked account catalogue and role-authorized register metadata. Consulting a department has no execution privileges. Explicit supported template commands and policy choices retain their local paths.

A field editor provides exact configuration. Signed-in Query threads and agent definitions sync to the account. Only the optional private file dialog sends files for recognition. The download is a self-contained HTML application with a fixed script and a data-only definition. It receives no chat history, user records, credentials or access to the private API. Use sample data only.
## Procurement agents and Studio creation

The procurement edition starts with Supplier Status Tracker, Tender Radar and Call Review. Future user projects persist. Run starts a fresh execution, requests fresh inputs when required or resumes a human review without approving it.

Apify reads the published synthetic tender board through one server-owned Actor configuration. No user text, private URLs or bank records go to that Actor. Environments without a connector can use the labelled sample edition. VNPT blocks execute Studio's preview functions. A human approval resumes from the captured source edition.

New titles describe the task. Desk text is limited to 100 CSS pixels with the full name accessible. Pip hands the brief to Query once. The default Proactive pointer illustrates assembly of the validated graph only. It respects the user's off switch, reduced motion and cancellation.

## Proactive Canvas in public Studio

With Proactive enabled, text and finalized speech share the selected agent's Query history. The visible draft, step IDs, an optional focused step and a masked request or edit event form the planning context. Actions are data, never selectors or executable code. The model can answer, ask a question or return a bounded edit plan. Suggestions require Apply. Destructive and review-removing proposals require explicit confirmation. A pointer may preview the plan without committing it. Stop, manual takeover, a changed revision or switching sessions invalidates pending playback. One accepted plan edits one draft in a single undoable operation. No action from this controller approves a run, sends mail, changes permissions or controls another app.
