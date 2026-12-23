# ATOMS virtual office v1

## ACB infrastructure scenario

The public demo login selects a synthetic employee workspace in this tab. It is not bank authentication.
GET `/api/v1/office?workspace=acb` adds a public read-only `bank` projection, grouped by record type.
Every row has a stable code. Amounts are integer VND, dates ISO, and times use Asia/Ho_Chi_Minh.
GET `/api/v1/acb/documents/{code}.{pdf|docx}` serves only published synthetic policy attachments.
Guests keep Industry Radar. The employee starts with procurement, banking news and AI signals.
Separate browser stores hold their sessions, workflows, schedules, runs, skills and assistant history.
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
The three browser namespaces separate assistants, workflows, schedules and results.
No report can initiate a settlement, change a grant, close a finding or contact a customer.
Each finding is a reference for human review at the edition date. Knowledge ingestion
uses separate immutable sources and read grants for the two additional role libraries.

## Sovereign workspace

ATOMS expands to Agentic Tool Operations & Manufacturing for Sovereignty. The first section after the tour describes bank control over data, infrastructure, AI and software. The public simulation and the private VPC or on-premises installation use separate origins, containers, credentials and volumes. Private clients disable browser speech services and external meeting links. Both installations use synthetic data.

The VNPT group in Skills/Tools and Query uses the same versioned skill set format and canvas inspector. Sample audio transcripts, OCR text, document fields, summaries, vnSocial topics and sentiment are deterministic previews. They do not authorize a provider call. A VNPT input supplies its own sample rows. SmartBot inbound accepts sample messages on a selected channel. Reply and notification nodes format local output for the chosen channel. Facebook, Zalo, Viber and Telegram are channel names, never destinations for an outbound request in the demo.

Only the personal assistant asks for a SmartBot intent. The classifier receives one prompt and returns one allowlisted intent. The assistant owns responses, history and routing. There is no reply text, tool execution or session selection in the classification contract. The demo uses a local classifier. A private adapter can supply the label after explicit configuration. A timeout, unknown label or unavailable service keeps the local path. Query builds and per-workflow help never invoke the classifier.

## Public tour and workspace access

The public root opens the English ATOMS agent tour with a Vietnamese language switch. The tour covers connected services, permitted activity and screen context, a proactive suggestion, prompt confirmation, workflow settings, an agent preview and the four pillars of sovereignty. **View workflow** first reveals the prompt on the same laptop. **Yes, preview** opens the workflow. The page keeps edits in memory, requests no device permissions and never submits prompts or schedules a real job.

The public tour has a single **Open Factory** link in the header. It opens the same bilingual sign-in form as the links on the agent card and at the end of the tour. The form accepts both `/login` and `/login/`. The tour and the form carry Vietnamese through `?lang=vi`. English is the default. **Try as guest** appears directly below **Sign in** and opens `/?view=building` without submitting the form. The decorative canvas respects reduced motion, and the form works without WebGL. Validation messages appear below the password without moving the controls. **Sign in with Google** and **Sign in with Microsoft** are disabled and marked **Coming soon**. Neither option loads a provider SDK, requests an account or redirects to OAuth.

The private root and private login retain the three-chapter office tour. Both tours support keyboard navigation, a fallback without WebGL and reduced motion. Sign-in uses an explicitly identified synthetic demo account. It records the demo session in the current tab only. Sign-out returns to the home page and leaves browser-owned builds intact. Public preview links to Building, Canvas, Agents and saved tools continue to work independently of sign-in. The landing page uses the current origin for both `/login` and `/?view=building`.

## Voice interaction

Chat Live uses the same command paths as typed input in Query and the assistant for one workflow. Listening requires an explicit microphone action. Interim recognition is a preview. Only finalized turns enter the current conversation. Browser recognition may use an online service. Browser speech playback can be muted. Ending a call, changing context or closing a panel stops audio and invalidates stale callbacks. Text remains available without voice support. Chat Live does not use the private VNPT gateway.

## VNPT file input

Query opens a separate file review dialog. The public server reports both recognition services disabled at `GET /api/vnpt/capabilities`. It does not accept files. With the [private proxy](../docs/vnpt-ai.md), an explicit confirmation sends one synthetic file for transcription or OCR. The user reviews the returned text before adding it to the current draft. GoMeet opens in another tab without passing any case or session data.

## Workflow editor

Archive opens the 3D Agentic Factory and groups Workers and Activity above Settings. All three views use the selected build and revision. The contextual workspace drawer can still open either view directly. Skills/Tools and Query share the skill catalog and saved recipes. A reusable set records a selection for a later build. Editing the library does not rewrite tools already created.

The public links `/?view=skills` and `/?view=agents` load without starting WebGL. `/?view=archive` opens the factory floor. The building has no separate lobby button. Existing `/?view=lobby` links still frame the entrance. Home returns to the tower.

The floating VNPT AI mark opens the same right-aligned, full-height personal assistant. Its header groups the VNPT AI logo with the assistant name at the left. Its local conversations have their own identifiers, draft and browser storage, separate from Query sessions, agent history and workflow help. Opening, sending, switching and deleting personal chats never starts a build, selects a desk or changes a Query draft. This demo uses local responses and synthetic text. It has no access to files, provider services or the private console.

The default workspace opens at the building entrance. The ATOMS wordmark returns to the tower. Go to Agents List and the Agents rail button open 2D cards. The 3D and 2D controls belong to the Agents view. In 2D, the vertical ellipsis selects Canvas (cards), Table or Graph. In 3D, the switch floats over the desk floor. The header holds search, VN/EN, notifications, display controls and New Agent. Recent builds and run receipts link to their activity or desk. The read marker is scoped to the employee.

New Agent opens a fresh Query beside Canvas. Sending a prompt switches to Canvas and keeps Query beside the workflow. A new session asks for a goal. The factory routes rule-based tasks and simulated analysis automatically. The Agents group covers every user-built automation. Workers lists the factory team by role. A factory worker has a fixed role. Selection focuses the camera and shows a read-only diagram of the input, role and deliverable. Search and Archive expose the same profile. Only deployed desk agents have a workflow editor. The first build in a session connects that canvas to its desk. Factory checkpoints and task events remain in Activity. Direct Canvas navigation stays independent of WebGL. Opening a desk from the directory or its 3D robot shows its workflow with both Query and Workflow Assistant closed. Back returns to the previous directory view. Workflow Assistant offers Edit agent for management, Query and publication. The sample desk runs the built-in Industry Radar graph until another graph is applied. Detaching restores the built-in graph. Radar keeps its previous local draft key. Factory workers have no editable drafts. Their profiles read the selected assignment without changing checkpoints. Desk previews start from the configured operation. Publishing a desk graph explicitly attaches its transformations to future manual and scheduled runs.

The factory chooses deterministic steps for record keeping, calculations, filtering and other fixed rules. Requests for analysis and synthesis can use simulated language-model skills. Explicit rules-only desk sessions exclude model skills. Desk drafts created with the older analysis template migrate to rule-based parsing. The editor, publication and execution paths reject model skills in worker graphs.

Each workflow is a directed acyclic graph of local skills with one output. Execution requires all nodes to be connected to that output. Edits and runs never submit prompts, contact social accounts or invoke hosted models. Social feeds, image annotations and model responses use synthetic fixtures and deterministic local rules. The preview shows per-node results before publication.

Skills and tools share one catalog. Each entry shows its definition and input/output contract. Built-ins remain immutable. A named copy can retain the original operation and apply explicit local transformations to its output. A dedicated set editor orders and saves up to 16 skills for later use in Query. VNPT entries display the VNPT AI mark with their function icon.

The Skills library accepts a description and produces a bounded recipe of supported text transformations. Recipes are saved in this browser. Inserted nodes retain a copy for preview, publication and scheduled runs. Neither descriptions nor results are evaluated as executable code.

## Agents and workers

Each new session gets a desk when its first build starts. Desks fill by assignment time, with the sample first, in bays of fifteen. Moving an agent changes its physical desk number. Dropping it onto an occupied desk swaps the two positions. Layout is saved by session ID in the browser, independently of schedules and history. The east racks show the public office snapshot and browser runtime respectively. No infrastructure credentials or private database details are available. Legacy single-version tools named Purchase requests or Industry news digest without an assignment timestamp remain in the directory. Their schedules pause until Restore desk or a new build reactivates them. A revision reuses its desk. The latest successful revision remains executable while a replacement builds or fails. The factory team, pedestrians and deployed agents have separate identities.

The browser stores desk configuration and recent receipts separately from tool sessions. Manual runs and schedules use the same local executor. A run either commits the complete chain with its outputs and next deadline or leaves all desks unchanged. Each call forwards filtered text to at most one successor. A path may visit up to eight distinct ready desks. Saving a configuration validates the graph and checks its edit revision. Data stays local and must be synthetic.

Scheduling is opt-in. Intervals use elapsed time and daily runs use the browser’s local clock. An open page checks deadlines and coalesces missed intervals into one run after resuming. Closing the last tab suspends execution. No server worker or remote feed is provisioned. The downloaded HTML contains the tool only, without the scheduler or agent history.

The standalone build imports a synthetic sample with a browser clock. The separate API-backed build reads the public office data at `GET /api/v1/office`. The resource is an intentionally public, read-only software team simulation. It has no access to trade workflows, private accounts, messages, approvals or provider keys. No login or write endpoint exists on this host. Existing identity checks apply unchanged on the private console.

The JSON object has `schema_version` 1, `project` (title), `started` and `now` (UTC epoch seconds from PostgreSQL), `duration` (seconds per loop), `rooms`, `agents` and `tasks`. A room has an id, name and responsibility. An agent has an id, name, role and room id. Every task has an id, agent id, title, artifact name, detail, start and end in seconds from cycle start. IDs are stable lowercase English strings. Times satisfy 0 ≤ start < end ≤ duration. A task is queued before start, in progress from start up to end, then complete. Each agent owns one task per cycle. Activity is the ordered sequence of starts and completions. The five departments are Product & Business, Solution Architecture, Software Engineering, Quality & Risk and Platform Operations. The server publishes a sample purchase request project. Its historic artifact property is retained for wire compatibility.

Clients use one clock for all views. The demo advances automatically and wraps at the cycle duration. Camera movement, reduced motion and inspection leave the simulation clock unchanged. On a failed refresh clients mark the last snapshot offline. Missing data or failed database access returns 503 with no internal error text. Apart from the capabilities resource above, requests to other API paths return 404 and unsupported methods on the public resource return 405. No credentials, user input, external actions or customer content enter this simulation.

## Agentic Factory workspace

The five departments have stable keys `product`, `architecture`, `engineering`, `quality` and `operations`. Every published person maps to exactly one desk and one task. The database-backed build shares a single polling loop and uses the server clock. The standalone frontend reads the bundled sample and uses the browser clock. Direct navigation to `/?view=canvas` defers the 3D renderer and district assets until the user enters 3D.

On page load the workspace selects the bundled Industry Radar demo. Entering Agentic Factory opens Query for the selected session. Locating a factory worker focuses its desk and keeps the worker details open on wide screens. The same 3D scene animates the camera between floors. Reduced motion changes floors immediately. Street pedestrians are scenery. The ten factory workers each identify one role and one checkpoint. Each department uses one species across 3D, portraits, search and the tour. Product uses foxes, Architecture owls, Engineering cats, Quality raccoons and Operations a penguin. Each worker has an individual coat color and a name. User-created agents retain separate robot avatars.

Each browser profile owns a list of sessions. A session has a kind (agent or worker, defaulting to agent for older sessions), an opaque id, a thread of user and assistant messages, and revisions. A revision records its request, creation time, tool definition, ordered checkpoints with timestamps, and optional build error. A definition contains a title, layout, fields with types, color and a set of supported modules. A new request or edit appends a revision. Asking a question leaves the tool unchanged. Changing sessions or selecting an earlier revision scopes every view, including downloads. Personal build checkpoints record actual local assembly and validation steps performed in the page. Interruption leaves the previous successful version available.

Query interprets supported requests with a browser-side template engine. A field editor provides exact configuration. Chat text and generated tools stay in the browser. Only the optional private file dialog sends files for recognition. No accounts or write endpoints are added. The download is a self-contained HTML application with a fixed script and a data-only definition. It receives no chat history, user records, credentials or access to the private API. Use sample data only.

### Mirror workday review in the public demo

Open `/?view=mirror&lang=vi` or `/?view=mirror&lang=en` to review a synthetic workday. Mirror starts no recorder and opens no run stream. The browser can also read a stopped synthetic shift summary up to 128 KiB. Report contents stay in memory. They are excluded from URLs, storage, chat and network requests.

The reviewer selects a suggestion with at least two reported matches. Counts are indicative. They cannot establish an actual match between amounts, permission to act, or the identity of an operator. A change of report, evidence selection or language clears approval. The optional `mirror.design/1` export contains a fixed template, aggregate counts, sample or summary origin and draft-only permissions.

On explicit confirmation, the reviewer can open the fixed template as an editable, unsent draft in a new local Query session. The report itself is discarded. Sending is a separate action. Exact templates use local tool definitions and edited text follows the existing Query path. No private service, live bank records, payments or outbound messages are involved.

### Personal voice and Mirror Live

On the public demo, Dictate appends one final phrase to the editable personal draft. Live chat instead submits completed phrases to the selected personal conversation and preserves that draft. Playback pauses listening. The user may interrupt, mute, end, or type. Browser speech services may process speech online. ATOMS does not store audio. The ordinary personal conversation stores text in the existing browser history. No voice capture starts on entry.

Mirror Live is a separate, ephemeral explanation of the selected synthetic proposal using local rules and counts. It cannot change selection, confirm, invoke Query or perform work. The browser may process spoken output as well as input. Use synthetic examples only.

An optional Qwen Live session in the personal assistant uses a dedicated, loopback-only preview endpoint. The browser sends the current utterance as text plus at most three preceding question and answer pairs from that same call. The server accepts only alternating user and assistant text, fixes the model to Qwen3 4B and provides no tools. The browser displays plain text. Closing the session or hiding the tab cancels pending work and drops context. No automatic forwarding of drafts, stored conversations, bank data or Mirror reports. No new production or private API is enabled.
