<p align="center">
  <a name="readme-top"></a><strong>VNPT AI Hackathon 2026</strong><br>
  <sub>Thank you, <a href="https://vnptai.io/"><strong>VNPT AI</strong></a>, for giving us one week to turn an idea into a working product. We hope to keep building ATOMS with you.</sub>
</p>

<h1 align="center"><img src="docs/images/header/atoms.png" width="40" alt="" align="absmiddle">ATOMS</h1>

<p align="center">
  <strong>Agentic Tool Operations &amp; Manufacturing for Sovereignty</strong><br>
  Turn everyday banking work into agents you can inspect, test and approve.
</p>

<p align="center">
  <a href="#pip-and-the-agentic-factory"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/header/pip-dark.png"><img src="docs/images/header/pip-light.png" width="140" alt="Pip · Ask a question or edit a workflow"></picture></a>
  <a href="#learning-from-work"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/header/recorder-dark.png"><img src="docs/images/header/recorder-light.png" width="140" alt="Skill Recorder · Show a task"></picture></a>
  <a href="#inside-the-factory"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/header/factory-dark.png"><img src="docs/images/header/factory-light.png" width="140" alt="Agentic Factory · Build agents"></picture></a>
  <a href="#where-vnpt-ai-fits"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/header/vnpt-dark.png"><img src="docs/images/header/vnpt-light.png" width="140" alt="VNPT AI · Explore skills"></picture></a>
</p>

<p align="center">
  <strong><a href="https://drive.google.com/file/d/16BQA7pdl-Ec3MKgpxZr6dfDYCsuIUe2J/view">▶ Watch the demo</a></strong> &nbsp;·&nbsp;
  <a href="#supplier-status-tracker">Walkthrough</a> &nbsp;·&nbsp;
  <a href="#system-architecture">Architecture</a> &nbsp;·&nbsp;
  <a href="#evaluation">Evaluation</a> &nbsp;·&nbsp;
  <a href="#developer-guide">Developer guide</a>
</p>

<p align="center">
  <a href="https://drive.google.com/file/d/16BQA7pdl-Ec3MKgpxZr6dfDYCsuIUe2J/view"><img src="docs/images/header/tour.gif" width="800" alt="ATOMS product tour from Pip’s first suggestion through Skill Recorder, workflow design and review. Open the full video."></a>
  <br><sub>Public access opens after the VNPT AI Hackathon 2026. Until then, <a href="https://drive.google.com/file/d/16BQA7pdl-Ec3MKgpxZr6dfDYCsuIUe2J/view">watch the full walkthrough on Google Drive</a>.</sub>
</p>

**ATOMS is a no-code agent builder for banking teams.** Describe a task in English or Vietnamese, demonstrate it on screen, or start from a pattern you repeat. **Pip** helps you define the rules. The **Agentic Factory** builds a workflow you can edit on Canvas. You decide which actions need a person’s approval.

## Supplier Status Tracker

**One supplier, two contracts. Which one is ready to sign?** A procurement officer sees two final agreements for Lotus Storage. One has been waiting for 39 days. The other has waited just three. The answer depends on the latest risk review for each contract.

1. In the procurement workspace, switch to **Agents in 2D** and select **Supplier Status Tracker**.
2. Open **Preview**, then **Status sheet** on Canvas. Select **Sources** to trace a row to its contract, risk assessment, supplier record and correspondence.
3. Compare the rows below. Choose **Approve & run**, then confirm the sheet before creating **Gmail drafts**. Review each draft separately. Sending it to the test outbox takes another click.

| Contract&nbsp;ID | Why the decision differs |
| --- | --- |
| `AR-26001` | **Awaiting review.** The first assessment cleared, but the newer one is still open. The officer follows up with Risk. |
| `AR-26009` | **Ready to sign.** The latest assessment cleared, the supplier is active and the contract is final. A person still decides whether to sign. |

The [tracker](backend/src/factory/application/services/supplier.py) matches [risk reviews](backend/src/factory/domain/supplier.py) by contract ID and chooses the latest version. Grouping by supplier name alone would hide this difference.

> [!NOTE]
> The walkthrough uses synthetic records and an internal test outbox. It never signs contracts or sends external email. The demo account shares saved work across browsers. Use sample data only.

The same workflow can start with a short brief in **New Agent**.

> Every morning, match contracts to their latest risk reviews and supplier records. Show the status, owner and source links in one sheet. After I review it, draft a reminder for each unresolved case older than seven days. Let me approve each draft.

<details>
<summary><strong>Two more workflows to try</strong> · Supplier Pulse and Call Review</summary>

- [Supplier Pulse](docs/agent-lifecycle-benchmark.md#supplier-pulse) uses Apify to collect sample posts from a training site. It removes duplicates, runs summary and sentiment analysis on separate branches, then ranks suppliers. Ask Pip to change one source without disturbing the others.
- [Call Review](docs/agent-lifecycle-benchmark.md#call-review) combines transcripts, quality scores and coaching notes by call ID. Add a human review step to the scoring node, then run the workflow again to see where it pauses.

</details>

## System architecture

<p align="center">
  <a href="docs/images/overview/01-atoms-stack.png"><img src="docs/images/overview/01-atoms-stack.png" width="680" alt="Five ATOMS layers, from the Studio interface and API through AI orchestration and data services to cloud infrastructure"></a>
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

### Where VNPT AI fits

An approved AI service can help **Pip understand a request** and also become a **skill the Factory puts inside an agent**. For example, an employee can dictate a task once, then reuse speech recognition on every call the resulting agent reviews.

- **SmartVoice** turns spoken Vietnamese into text for a brief or a call review.
- **SmartReader** extracts fields from scanned documents. A workflow can compare a contract ID and expiry date with the source record and flag discrepancies.
- **SmartBot** can help the personal assistant identify intent. On Canvas, the SmartBOT RAG preview retrieves an approved policy excerpt locally.
- **vnSocial** offers a way to monitor mentions of selected suppliers. The Studio preview uses sample posts.

The [VNPT integration guide](docs/vnpt-ai.md) explains which skills use sample data and which require a configured API gateway. Adding a skill to Canvas does not grant access to the provider.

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

**How a build becomes a graph.** The Factory retrieves permitted context, plans the steps and checks its plan against the brief. If it finds a gap, it can revise the plan or return a question to Pip. The compiler turns the plan into a directed acyclic graph. Independent branches can read the same input and join their results by a key such as a call ID.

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

In the proposed bank VPC, employees authenticate through the bank’s identity provider. A policy gateway limits which fields may reach an approved model. The delivery service rechecks access and source versions before acting on an approved draft. The audit trail connects the reviewer, evidence and agent version.

[Enterprise deployment](docs/runbooks/sovereign.md) · [Cloud operations](docs/runbooks/gcp.md) · [Rollback](docs/runbooks/rollback.md)

## Evaluation

The [December 2026 benchmark](docs/agent-lifecycle-benchmark.md) used synthetic tasks in Vietnamese and English. It measured build conformance, repeatability and edit accuracy.

| Test | Observed result |
| --- | --- |
| New agent | **12/12** drafts reached `TESTED` with every required skill. |
| Request replay | **12/12** repeated requests returned the existing build without another model call. |
| Canvas edits | **9/9** first edits and **9/9** follow-up edits selected the expected operation, node and parameters. |

**Supplier workflow.** In a separate [test with synthetic records](docs/acceptance.md#supplier-readme-checks), the tracker matched **10/10** contract outcomes and **40/40** source references. All six approved reminders reached the test outbox once. Six unapproved attempts and six duplicate attempts were blocked. This run tested local rules and delivery controls. It did not measure live model accuracy or time saved by employees.

[Usage data](docs/agent-lifecycle-usage.csv) · [Benchmark script](scripts/benchmark-agent-lifecycle.py) · [Supplier tests](backend/tests/contract/test_supplier.py)

## Developer guide

**Local frontend preview.** Use Node.js 22.13+ and pnpm 10.28.0 on an isolated build host. Start in the repository root. This build uses bundled sample data.

```sh
cd frontend
pnpm install --frozen-lockfile
pnpm run build:factory
pnpm run preview
```

Open the loopback URL printed by Vite. For the database-backed workspace, follow the [Google Cloud runbook](docs/runbooks/gcp.md). On the verified project host, run the checks from the repository root.

```sh
bash scripts/vnpt-gcp test-api
bash scripts/vnpt-gcp test-web
```

| Working on | Start here |
| --- | --- |
| Product and use cases | [Product guide](ATOMS.md) · [Supplier walkthrough](docs/supplier-status-tracker.md) · [Image and text inputs](docs/input-workflows.md) |
| Interface and 3D | [Studio](frontend/src/features/studio) · [3D office](frontend/src/plugins/office3d) · [Asset credits](assets/district/README.md) |
| Workflow and execution | [Factory design](docs/langgraph-factory.md) · [Recorder contract](contracts/recorder.md) · [Browser agents](docs/runbooks/browser-agents.md) |
| API and storage | [Contracts](contracts) · [Database migrations](backend/migrations) · [Enterprise runtime](backend/src/factory/sovereign) |
| Verification | [Browser tests](tests/e2e) · [Cloud workflow](.github/workflows/atoms-main.yml) · [Acceptance log](docs/acceptance.md) |

<p align="center"><a href="#readme-top">Back to top</a></p>
