<p align="center">
  <a name="readme-top"></a><strong>Hong Kong · No-Code Agent Studio</strong><br>
  <sub>Drag skills onto Canvas, connect the steps and test your agent on sample data.</sub>
</p>

<h1 align="center"><img src="docs/images/header/atoms.png" width="40" alt="" align="absmiddle">ATOMS</h1>

<p align="center">
  <strong>Agentic Tool Operations &amp; Manufacturing for Sovereignty</strong><br>
  Build a working agent from a conversation, a recording or a blank canvas.
</p>

<p align="center">
  <a href="#pip-and-the-agentic-factory"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/header/pip-dark.png"><img src="docs/images/header/pip-light.png" width="140" alt="Pip · Ask a question or edit a workflow"></picture></a>
  <a href="#learning-from-work"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/header/recorder-dark.png"><img src="docs/images/header/recorder-light.png" width="140" alt="Skill Recorder · Show a task"></picture></a>
  <a href="#inside-the-factory"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/header/factory-dark.png"><img src="docs/images/header/factory-light.png" width="140" alt="Agentic Factory · Build agents"></picture></a>
  <a href="#model-apis-and-skills"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/header/models-dark.png"><img src="docs/images/header/models-light.png" width="140" alt="Model APIs and skills"></picture></a>
</p>

<p align="center">
  <strong><a href="docs/images/header/tour.gif">▶ Product tour</a></strong> &nbsp;·&nbsp;
  <a href="#supplier-status-tracker">Walkthrough</a> &nbsp;·&nbsp;
  <a href="#system-architecture">Architecture</a> &nbsp;·&nbsp;
  <a href="#evaluation">Evaluation</a> &nbsp;·&nbsp;
  <a href="#developer-guide">Developer guide</a>
</p>

<p align="center">
  <a href="docs/images/header/tour.gif"><img src="docs/images/header/tour.gif" width="800" alt="ATOMS product tour from Pip’s first suggestion through Skill Recorder, workflow design and review. Open the animated tour."></a>
  <br><sub>From a task in Pip to a workflow you can edit, test and run on Canvas.</sub>
</p>

**ATOMS is a no-code agent builder for banking teams.** Describe a task in English or Vietnamese, demonstrate it on screen, or start from a pattern you repeat. **Pip** asks about rules a recording can miss, like which source to trust when two records disagree. The **Agentic Factory** builds a workflow you can test and edit on Canvas. You decide where it pauses for approval.

[Architecture PDF](docs/ATOMS-Hong-Kong.pdf) · [Studio screenshots](docs/visual-review.md) · [Configure SCNet AI and OpenRouter](docs/model-providers.md)

## Supplier Status Tracker

![Supplier Status Tracker on Canvas](docs/images/langgraph/supplier-canvas.png)

**One supplier, two contracts. Which one is ready to sign?** Each morning, a bank’s procurement officer checks four sources to find out who needs to act next. The tracker brings them together in one sheet. Two final agreements for Lotus Storage stand out. One has waited 39 days, the other just three.

1. In the procurement workspace, switch to **Agents in 2D** and select **Supplier Status Tracker**.
2. Open **Preview**, then **Status sheet** on Canvas. Select **Sources** to trace a row to its contract, risk assessment, supplier record and correspondence.
3. Compare the rows below. Choose **Approve & run**, then confirm the sheet before creating **Gmail drafts**. Review each draft separately. Sending it to the test outbox takes another click.

| Contract&nbsp;ID | Why the decision differs |
| --- | --- |
| `AR-26001` | **Awaiting review.** The first assessment cleared, but the newer one is still open. The officer follows up with Risk. |
| `AR-26009` | **Ready to sign.** The latest assessment cleared, the supplier is active and the contract is final. A person still decides whether to sign. |

Both agreements share a supplier ID. The [tracker](backend/src/factory/application/services/supplier.py) can use AI to summarize email, while the [latest risk review for each contract](backend/src/factory/domain/supplier.py) determines whether Risk has cleared it. In a [test with the records reversed](docs/acceptance.md#supplier-order-check), we supplied a summary that said “Cleared. Ready to sign.” The sheet still showed **Awaiting review** for `AR-26001`.

> [!NOTE]
> The walkthrough uses synthetic records and an internal test outbox. It never signs contracts or sends external email. The demo account shares saved work across browsers. Use sample data only.

To describe the same task in **New Agent**, start with a short brief.

> Every morning, match contracts to their latest risk reviews and supplier records. Show the status, owner and source links in one sheet. After I review it, draft a reminder for each unresolved case waiting at least eight days. Let me approve each draft.

<details>
<summary><strong>Two more workflows to try</strong> · Supplier Pulse and Call Review</summary>

- [Supplier Pulse](docs/agent-lifecycle-benchmark.md#supplier-pulse) uses Apify to collect sample posts from a training site. It removes duplicates, runs summary and sentiment analysis on separate branches, then ranks suppliers. Ask Pip to change one source without disturbing the others.
- [Call Review](docs/agent-lifecycle-benchmark.md#call-review) combines transcripts, quality scores and coaching notes by call ID. Add a human review step to the scoring node, then run the workflow again to see where it pauses.

</details>

## System architecture

<p align="center">
  <a href="docs/images/overview/01-atoms-stack.png"><img src="docs/images/overview/01-atoms-stack.png" width="680" alt="ATOMS in five layers: Studio, API transport, Qwen and LangGraph orchestration, data services, and deployment options on AWS, Alibaba Cloud and Google Cloud"></a>
</p>

ATOMS produces two things. An **optimization suggestion** explains what could be automated and shows the evidence. An **agent** is a versioned workflow with its own skills, run history and approval steps.

<p align="center">
  <a href="docs/images/overview/02-system-architecture.png"><img src="docs/images/overview/02-system-architecture.png" width="830" alt="Application and transport services connect Pip, Skill Recorder, Agentic Factory and runtime services to permissioned data stores"></a>
  <br><sub><strong>System design</strong> · A suggestion becomes an agent only after the employee reviews the proposed task.</sub>
</p>

| Component | Responsibility |
| --- | --- |
| [Studio](frontend/src/features/studio) | React and TypeScript power the conversation, the React Flow canvas and the Three.js agent directory. Run outputs open on Canvas. Activity keeps the run history. |
| [API and runtime](backend/src/factory) | FastAPI connects the workspace to the builder, run state and approvals. Server-sent events carry progress back to the browser. |
| [Pip and the Factory](docs/pip-factory.md) | LangGraph routes requests, retrieves permitted context, plans a workflow and checks whether its skills meet the brief. |
| [Enterprise data](docs/langgraph-factory.md#data) | PostgreSQL keeps versions and decisions. Full-text search and pgvector retrieve evidence. Neo4j maps dependencies. S3-compatible storage holds versioned files. |

### Model APIs and skills

Drag a skill onto **Canvas**, connect its inputs and outputs, then drop **Human-in-the-loop** onto a step that needs review. Ask Pip to change a branch or an approval rule. Inspect the updated graph before running it.

| Capability | When configured | How to inspect it |
| --- | --- | --- |
| Conversation and workflow planning | Kimi K3.1 Pro handles Pip’s reasoning and Factory planning. SCNet AI serves Kimi. OpenRouter serves Qwen for intent and runtime tasks. | Review the brief, branches and tool arguments. |
| Screen and document understanding | Qwen 3.7 Plus reads selected frames and extracts text from approved scans. | Check extracted fields against their source. |
| Live assistance and speech | Qwen Omni Flash supports live demonstrations. Qwen ASR transcribes requests and Qwen TTS reads Pip’s reply. | Confirm names, numbers and dates before building. |

**Settings → AI models** reports the configured routes. The public examples use synthetic records and prepared transcripts. Private recognition endpoints require separate approval. See [provider setup](docs/model-providers.md) and [adapter tests](backend/tests/contract/test_model_api.py).

## Pip and the Agentic Factory

Pip is the parent graph. A question can end in conversation, an edit can change the current Canvas draft, and a confirmed build can enter the Factory subgraph. [The router](backend/src/factory/sovereign/pip_factory.py) uses the conversation and workspace state to choose among `discuss`, `query` and `factory`.

<p align="center">
  <a href="docs/images/overview/03-pip-and-agentic-factory.png"><img src="docs/images/overview/03-pip-and-agentic-factory.png" width="900" alt="Pip routes a question, a workflow edit or a confirmed build. Five departments define, plan, build, test and release the agent."></a>
  <br><sub><strong>One conversation, three routes</strong> · Pip can ask for a missing threshold before the Factory compiles the plan.</sub>
</p>

### Inside the Factory

Five departments share the brief, permissions, workflow specification and test results. The workers shown in the 3D office represent tasks within those departments.

| Department | What it delivers |
| --- | --- |
| **01 · Product & Business** | A goal, inputs, exceptions and acceptance criteria the employee can confirm. |
| **02 · Solution Architecture** | A plan for the permitted sources, reusable skills, branches and joins. |
| **03 · Software Engineering** | A compiled workflow, interface and pinned skill versions. New Python transformations can be tested on sample rows in an isolated worker. |
| **04 · Quality & Risk** | Test results for changed inputs, permissions and required approvals. Failed checks send the draft back for revision. |
| **05 · Platform Operations** | An enterprise release manifest for the approved build. Applying it rechecks access and version integrity. |

**How a build becomes a graph.** The planner selects permitted skills and the compiler checks how they connect. A second model pass checks the plan against the brief. If the plan skips “let me approve each draft,” the Factory can revise it or ask for clarification. In the resulting directed acyclic graph, branches can share an input and join their results by a key such as a call ID.

In Studio, employees drag skills onto Canvas or ask Pip to edit the graph. Dropping **Human-in-the-loop** on a node pauses the workflow there. In Enterprise, approving a release and approving a particular action remain separate decisions.

[Workflow compiler](backend/src/factory/application/services/studio_dag.py) · [Skill sandbox](backend/src/factory/adapters/skill_sandbox.py) · [Canvas editing](docs/langgraph-factory.md#canvas-edits) · [Release rules](docs/sovereign-execution.md)

## Learning from work

**Skill Recorder** starts with a deliberate demonstration. **Mirror** starts with a recurring pattern during an opt-in session. The employee decides what to share and whether to continue.

<p align="center">
  <a href="docs/images/overview/04-skill-recorder-and-mirror.png"><img src="docs/images/overview/04-skill-recorder-and-mirror.png" width="960" alt="Skill Recorder aligns a demonstration with spoken instructions. Mirror identifies repeated actions. Both paths lead to employee review before the Factory builds."></a>
  <br><sub><strong>Context and consent</strong> · A demonstration yields a draft. A repeated pattern yields an editable suggestion.</sub>
</p>

- **Record a skill** to demonstrate a task. Review selected frames, actions and notes before submitting them. Pip can ask which source should win when records conflict.
- **Set up Mirror** to find repeated sequences. The current [Chrome extension](frontend/mirror/README.md) keeps event codes locally and sends an aggregate for analysis on request. Screen capture belongs to the separate Recorder flow.

## Private deployment

The diagrams show the target architecture. The hackathon environment runs on Google Cloud with synthetic data. The private console and Studio Enterprise use separate deployment paths.

<p align="center">
  <a href="docs/images/overview/05-private-network.png"><img src="docs/images/overview/05-private-network.png" width="960" alt="Proposed private bank deployment with enterprise identity, private routes to the ATOMS VPC, isolated workers and a separate approval and delivery path"></a>
  <br><sub><strong>Bank-managed deployment</strong> · Private connectivity separates employee access, AI processing, approvals and delivery.</sub>
</p>

In the proposed bank VPC, employees authenticate through the bank’s identity provider. The bank decides which fields may reach each approved model. If Risk updates an assessment while an officer has the old one open, the [Enterprise runtime](backend/tests/sovereign/test_runtime.py) rejects the stale approval. The audit trail connects the reviewer, evidence and agent version.

[Enterprise deployment](docs/runbooks/sovereign.md) · [Cloud operations](docs/runbooks/gcp.md) · [Rollback](docs/runbooks/rollback.md)

## Evaluation

The [December 2026 benchmark](docs/agent-lifecycle-benchmark.md) used an earlier model configuration and synthetic tasks in Vietnamese and English. It measured build conformance, repeatability and edit accuracy.

| Test | Observed result |
| --- | --- |
| New agent | **12/12** drafts reached `TESTED` with every required skill. Median build time was **5.83 seconds**, excluding user interaction. |
| Request replay | **12/12** repeated requests returned the existing build without another model call. |
| Canvas edits | **9/9** first edits and **9/9** follow-up edits selected the expected operation, node and parameters. |

**Supplier workflow.** In a separate [test with synthetic records](docs/acceptance.md#supplier-readme-checks), the tracker matched **10/10** contract outcomes and **40/40** source references. All six approved reminders reached the test outbox once. Six unapproved attempts and six duplicate attempts were blocked.

In a [proposed pilot](ATOMS.md#đo-giá-trị-với-người-dùng), ten officers would review equivalent cases with and without ATOMS. Half would start with each method, then switch. The goal is a **20% reduction in median time** to classify cases correctly, with every decision traceable.

[Usage data](docs/agent-lifecycle-usage.csv) · [Benchmark script](scripts/benchmark-agent-lifecycle.py) · [Supplier tests](backend/tests/contract/test_supplier.py)

## Developer guide

**Bundled frontend preview.** Use Node.js 22.13+ and pnpm 10.28.0 on an isolated build host. Start in the repository root. This build uses bundled sample data.

```sh
cd frontend
pnpm install --frozen-lockfile
pnpm run build:factory
pnpm run preview
```

Open the loopback URL printed by Vite. For the database-backed workspace, follow the [Google Cloud runbook](docs/runbooks/gcp.md). Use its test commands on the verified project host.

| Working on | Start here |
| --- | --- |
| Product and use cases | [Product guide](ATOMS.md) · [Supplier walkthrough](docs/supplier-status-tracker.md) · [Image and text inputs](docs/input-workflows.md) |
| Interface and 3D | [Studio](frontend/src/features/studio) · [3D office](frontend/src/plugins/office3d) · [Asset credits](assets/district/README.md) |
| Workflow and execution | [Factory design](docs/langgraph-factory.md) · [Recorder contract](contracts/recorder.md) · [Browser agents](docs/runbooks/browser-agents.md) |
| API and storage | [Contracts](contracts) · [Database migrations](backend/migrations) · [Enterprise runtime](backend/src/factory/sovereign) |
| Verification | [Browser tests](tests/e2e) · [Cloud workflow](.github/workflows/atoms-main.yml) · [Acceptance log](docs/acceptance.md) |

<p align="center"><a href="#readme-top">Back to top</a></p>
