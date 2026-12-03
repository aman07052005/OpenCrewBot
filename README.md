<div align="center">

<img src="docs/logo.svg" alt="OpenCrewBot logo" width="96" />

# OpenCrewBot 2.0

### Autonomous AI Workforce & Multi-Agent Orchestration Platform

**EDXSO AI Engineer Intern — Assignment 3**

[![Next.js](https://img.shields.io/badge/Next.js-16.4.6-000000?logo=nextdotjs)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19.3.0-149ECA?logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript)](https://www.typescriptlang.org/)
[![Tests](https://img.shields.io/badge/tests-137%20passed-2E8B57)](#testing-and-verification)
[![Railway](https://img.shields.io/badge/demo-Railway-7B61FF?logo=railway)](https://opencrewbot-public-demo-production.up.railway.app)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Plan work. Assign agents. Review actions. Follow execution through to a synthesized result.**

</div>

---

## Live interactive application

<div align="center">

### [Open the OpenCrewBot 2.0 public demo](https://opencrewbot-public-demo-production.up.railway.app)

**No OpenCrewBot username, password, registration, or access code is required.** Each visitor receives an independent workspace automatically. Choose **MOCK** to explore conversations and workflows immediately; no model API credentials are needed for MOCK execution.

[![Watch the product demonstration](https://img.shields.io/badge/Watch%20product%20demonstration-Google%20Drive-4285F4?style=for-the-badge&logo=googledrive&logoColor=white)](https://drive.google.com/file/d/1pb9Zw0F4gk-XodgpDLLWjhxoU3lM1YDy/view?usp=sharing)

</div>

MOCK is a labeled simulation for trying the product flow. Some registered skills perform deterministic local calculations in either execution mode; they are identified separately below. LIVE model inference and real provider integrations require their own authorized credentials or OAuth connection.

## Contents

- [Project overview](#project-overview)
- [Major features](#major-features)
- [Technology stack](#technology-stack)
- [System architecture](#system-architecture)
- [Multi-agent execution workflow](#multi-agent-execution-workflow)
- [Assignment module coverage](#assignment-module-coverage)
- [Agent and room directory](#agent-and-room-directory)
- [Registered executable skills](#registered-executable-skills)
- [Quick reviewer guide](#quick-reviewer-guide)
- [Local installation](#local-installation)
- [Testing and verification](#testing-and-verification)
- [Configuration and limitations](#configuration-and-limitations)
- [Supporting documentation](#supporting-documentation)
- [Upstream attribution and license](#upstream-attribution-and-license)

## Project overview

Teams often split research, analysis, writing, planning, and review across people and tools. That can make ownership, dependencies, approvals, and the status of work hard to follow. OpenCrewBot provides a workspace where configurable AI agents can collaborate through conversations or structured workflows, while people remain able to inspect plans, approve sensitive actions, and review results.

OpenCrewBot 2.0 builds on [Studio1-OSS/OpenCrewBot](https://github.com/Studio1-OSS/OpenCrewBot). The upstream project provides the Next.js application, agent conversations, rooms, Mastra runtime, and core profile and memory concepts. Assignment 3 adds the persistent workflow engine, Chief of Staff planning, Agent Factory, collaboration coordination, executable skill registry, approval flow, scheduled workflows, model routing, provider integrations, and the public visitor-workspace implementation described here.

## Major features

- **Nine preconfigured interactive agents** with distinct roles and enabled executable skills.
- **Four specialist collaboration rooms** with seeded participants, plus the original general Studio room.
- **Eight registered executable skills** with server-validated inputs and agent authorization.
- **Dynamic Agent Factory** for creating and configuring agents.
- **Chief of Staff** for converting objectives into reviewable task plans.
- **Persistent workflow execution** with task dependencies, retries, cancellation, and recovery handling.
- **Multi-agent collaboration** with delegated work, review, and final synthesis.
- **Human approval and rejection** for supported external actions, with decision records.
- **Persistent memory** for agents, rooms, projects, preferences, decisions, and history.
- **Scheduled workflows** with persisted occurrence history and pause/resume controls.
- **Model routing and provider configuration** for supported local and hosted models.
- **External integrations** including supported GitHub, Gmail/Composio, MCP, Tavily, and browser paths, subject to configuration and authorization.
- **Anonymous visitor workspace isolation** in the public Railway deployment.

## Technology stack

| Area | Technologies | Use in this project |
| --- | --- | --- |
| Frontend and application server | Next.js 16.4.6, React 19.3.0, TypeScript 5 | App Router UI, server routes, and server-rendered application features. |
| Styling and interface utilities | Tailwind CSS 4, `clsx`, `tailwind-merge`, Lucide React | Responsive styling and UI composition. |
| AI orchestration | Mastra Core 1.76.0, Mastra Memory 1.37.0, Mastra libSQL 1.26.0 | Agent runtime, memory integration, and persistence adapters. |
| Model and tool integrations | AI SDK OpenAI-compatible 2.0.62, Mastra MCP, Tavily, Composio | Configurable model access and supported tool/provider connections. |
| Data and validation | SQLite through `@libsql/client` 0.18.x, Zod 4 | Application and workflow persistence; validated API and skill inputs. |
| Tests and code checks | Node.js test runner, TypeScript, ESLint 9 | Automated tests, type checking, and linting. |
| Package and deployment | pnpm 11.21.0, Railway | Reproducible dependency installation and the public demo deployment. |

Exact dependency declarations are maintained in [`package.json`](package.json) and [`pnpm-lock.yaml`](pnpm-lock.yaml). Version ranges marked with `^` are resolved to the locked package version by the lockfile.

## System architecture

The public Railway service assigns a random browser visitor identifier and scopes each request to a hashed workspace namespace. Each workspace has its own application storage, Mastra runtime/database, memory files, encrypted visitor credentials, event scope, and Composio identity. The public service uses the original UI and execution engine. The pre-existing private deployment remains separate and retains its database and Nginx authentication.

```mermaid
flowchart TB
  Browser[Visitor browser]
  Cookie[HttpOnly visitor-session cookie]
  Railway[Public Railway deployment]
  Proxy[Next.js proxy and public API policy]
  Context[Workspace context via AsyncLocalStorage]
  Namespace[Hashed visitor namespace]
  SQLite[(Visitor SQLite application data)]
  MastraDB[(Visitor Mastra store and runtime data)]
  Memory[Visitor memory workspace]
  Creds[Encrypted visitor provider credentials]
  Events[Workspace-scoped event bus]
  UI[Original OpenCrewBot UI and APIs]
  Runtime[Mastra agent runtime and model routing]
  CoS[Chief of Staff planner]
  Coord[Collaboration coordinator]
  Engine[Persistent workflow execution engine]
  Skills[Registered skills and validation]
  Approval[Human approval and action policy]
  Scheduler[Workspace-aware scheduler]
  Composio[Visitor-scoped Composio identity]
  Providers[Authorized model and external providers]
  Private[Existing private deployment]
  Nginx[Nginx authentication]
  PrivateDB[(Existing private database)]

  Browser -->|first visit: receive session| Railway
  Cookie --> Railway
  Railway --> Proxy --> Context --> Namespace
  Proxy --> UI
  UI --> CoS --> Engine
  UI --> Coord --> Engine
  UI --> Approval --> Engine
  Engine --> Runtime
  Engine --> Skills
  Engine --> SQLite
  Runtime --> MastraDB
  Runtime --> Memory
  Context --> Events
  Scheduler --> Namespace
  Scheduler --> Engine
  Namespace --> SQLite
  Namespace --> MastraDB
  Namespace --> Memory
  Namespace --> Creds
  Namespace --> Events
  Approval --> Composio
  Runtime --> Providers
  Composio --> Providers
  Private --> Nginx --> PrivateDB
```

The public workspace identifier is derived from a random cookie value and is not used directly as a filesystem path. Provider credentials are isolated and encrypted at rest using the configured deployment encryption key. External provider access still requires the visitor to configure or authorize that provider. The private deployment follows its existing owner-controlled architecture and is not converted into the public visitor model.

See [`docs/architecture.md`](docs/architecture.md) for the original component map and persistence details. Its single-owner local deployment notes describe that deployment context; the public workspace path above reflects the current visitor-enabled service.

## Multi-agent execution workflow

```mermaid
flowchart TD
  Goal[Visitor enters an objective and selects agents] --> Planner[Chief of Staff plans tasks]
  Planner --> Validate[Validate task graph, agents, skills, and dependencies]
  Validate -->|invalid| Edit[Show validation feedback and revise plan]
  Edit --> Planner
  Validate --> Review[Human reviews and edits the plan]
  Review -->|save| Persist[Persist run and task graph]
  Persist --> Start[Human starts execution]
  Start --> Ready[Select tasks whose dependencies are complete]
  Ready --> Execute[Run authorized skill or assigned agent]
  Execute --> Result[Persist task output and attempt history]
  Result --> More{More tasks ready?}
  More -->|yes| Ready
  More -->|no| Action{Supported external action requested?}
  Action -->|yes| Pending[Show request and wait for human decision]
  Pending -->|approve| Invoke[Validate approval and invoke authorized action]
  Pending -->|reject| Reject[Record rejection; block dependent work]
  Invoke --> ReviewWork[Review completed work]
  Reject --> ReviewWork
  Action -->|no| ReviewWork
  ReviewWork -->|revision or review tasks remain| Ready
  ReviewWork -->|all work complete| Synthesis[Final synthesis combines task outputs]
  Synthesis --> Complete[Persist and display final result]
```

A valid plan must use registered skills enabled for the assigned agent. Approval applies to supported external actions; it does not grant new provider access or change an agent's configured permissions. See [`docs/chief-of-staff.md`](docs/chief-of-staff.md), [`docs/execution-engine.md`](docs/execution-engine.md), and [`docs/permissions-and-approvals.md`](docs/permissions-and-approvals.md).

## Assignment module coverage

| Module | Implemented functionality | Documentation |
| --- | --- | --- |
| **A — Chief of Staff** | Natural-language planning, agent and capability selection, dependency-aware task graphs, editable plan review, and final synthesis. | [Chief of Staff](docs/chief-of-staff.md) · [Execution engine](docs/execution-engine.md) |
| **B — Agent Factory** | Dynamic agent profile creation and configuration, with editable generated drafts. | [Agent Factory](docs/agent-factory.md) |
| **C — Collaboration** | Room-based collaboration, delegation, review, continuation, and synthesis stages. | [Collaboration](docs/collaboration.md) |
| **D — Execution engine** | Persistent runs and tasks, dependency scheduling, retries, cancellation, recovery handling, and history. | [Execution engine](docs/execution-engine.md) |
| **E — Persistent memory** | Agent, room, project, preference, and decision memory with editing and provenance. | [Persistent memory](docs/persistent-memory.md) |
| **F — Executable skills** | Eight registered, schema-validated skill handlers, authorized per agent. | [Skills and tools](docs/skills-and-tools.md) |
| **G — Permissions and approvals** | Approval policies, human decisions, supported action controls, and audit details. | [Permissions and approvals](docs/permissions-and-approvals.md) |
| **H — Integrations** | Configurable provider connections and supported GitHub, Gmail/Composio, and MCP workflows. | [Integrations](docs/integrations.md) |
| **I — Scheduled workflows** | Persisted schedules and occurrences with pause/resume and execution settings. | [Scheduled workflows](docs/scheduled-workflows.md) |
| **J — Model configuration** | Per-agent model settings and supported provider routing. | [Multi-model intelligence](docs/multi-model-intelligence.md) · [Module J acceptance notes](docs/module-j-acceptance.md) |

See the [assignment verification record](docs/assignment-verification.md) for module-level evidence and limitations. That document contains earlier verification notes; the newer test and deployment status reported for this README is summarized in [Testing and verification](#testing-and-verification).

## Agent and room directory

The public demo has nine seeded agents. The three original profiles are part of the base application; six additional synthetic profiles are initialized for the public demo. “Executable skills” lists the registered skills assigned to that profile, not every external tool available in a given environment.

| Agent | Role | Configured executable skills | Capability focus |
| --- | --- | --- | --- |
| **Scout** | Research | Market Research; Competitor Analysis | Research framing and evidence-led competitor comparison. |
| **Quill** | Writing | Presentation Creation; Email Drafting | Clear writing, presentation outlines, and unsent email drafts. |
| **Atlas** | Planning | Presentation Creation | Breaking work into steps and structuring deliverables. |
| **Spark** | Marketing Strategist | Market Research; Competitor Analysis | Synthetic demo profile for market intelligence and campaign planning. |
| **Forge** | Development Engineer | Code Review | Synthetic demo profile for supplied-code review and development planning. |
| **Cipher** | Business Analyst | Data Analysis | Synthetic demo profile for metrics and structured-data analysis. |
| **Ledger** | Financial Analyst | Financial Modelling | Synthetic demo profile for financial calculations and forecasts. |
| **Sentinel** | Quality Reviewer | Code Review | Synthetic demo profile for quality and risk review. |
| **Beacon** | Outreach Specialist | Lead Generation; Email Drafting | Synthetic demo profile for supplied business records and outreach drafts. |

The four specialist public rooms and their seeded participants are:

| Room | Participants | Focus |
| --- | --- | --- |
| **Market Intelligence** | Scout, Spark, Cipher | Synthetic university market intelligence and competitor comparison. |
| **Marketing Campaign** | Spark, Quill, Beacon | Student recruitment and outreach planning. |
| **Business Analytics** | Cipher, Ledger, Atlas | Admissions-funnel and financial analysis. |
| **Development Team** | Forge, Sentinel, Atlas | Code review and engineering planning. |

The original **Studio** room remains as the general room for Atlas, Scout, and Quill. Visitors can create additional agents and rooms in their workspace.

## Registered executable skills

These eight skills are registered server-side and their inputs are validated. Outputs are persisted as task results and can feed dependent tasks. “Deterministic” means the handler computes from supplied data locally rather than asking a model to calculate the result.

| Skill | Inputs | Outputs and boundaries |
| --- | --- | --- |
| **Market Research** | Research question; optional industry, geography, and supplied evidence. | Evidence-led findings or a clearly labeled research framework and evidence gaps. Does not fetch fresh market data itself. |
| **Competitor Analysis** | Competitor names and optional supplied pricing, customer, positioning, strengths, weaknesses, and evidence. | Structured comparison, opportunities, and research gaps based on the supplied information. |
| **Financial Modelling** | Revenue, costs, and optional cost, tax, unit, period, growth, or projection assumptions. | Deterministic financial calculations and projections based on the input assumptions. |
| **Presentation Creation** | Title, audience, objective, optional slide count, and recommendations. | A Markdown presentation outline with speaker notes; it does not export PPTX. |
| **Email Drafting** | Recipient role, objective, optional tone, subject, and call to action. | Editable email draft; it never sends the email. |
| **Code Review** | Explicit repository-relative file paths and supplied file contents. | Read-only static review findings and suggestions from the supplied text; it does not access a repository itself. |
| **Data Analysis** | CSV or JSON records; optional grouping and value-column selection. | Bounded profiling, summaries, grouped aggregation, chart data, and an analysis artifact. CSV/JSON are supported, not native XLSX. |
| **Lead Generation** | Industry, geography, qualification criteria, and supplied organization records. | Qualification and organization of supplied public business records; no live prospecting or personal-contact collection. |

MOCK workflow execution is simulated. Deterministic skill handlers compute real results from their supplied inputs even when called inside a MOCK-labeled run. This distinction matters: a simulated market plan is not evidence that fresh market research was performed.

## Quick reviewer guide

1. [Open the public application](https://opencrewbot-public-demo-production.up.railway.app). No OpenCrewBot sign-in is required.
2. Choose **MOCK** and open an agent to start an interactive conversation.
3. Use **New bot** or **Agent Factory** to create an agent; review and save the configuration.
4. Open one of the collaboration rooms, select participants, and enter a collaboration objective.
5. Generate a plan and inspect its assigned agents, enabled skills, and dependencies before saving it.
6. Start the saved workflow. For a supported external action, inspect the request and approve or reject it in the approval interface.
7. Follow task progress and open the completed run to inspect individual outputs and the final synthesized result.

For a recorded walkthrough, see the [Google Drive demonstration](https://drive.google.com/file/d/1pb9Zw0F4gk-XodgpDLLWjhxoU3lM1YDy/view?usp=sharing) and [`docs/demo-guide.md`](docs/demo-guide.md).

## Local installation

### Requirements

- Node.js 24.
- pnpm 11.21.0 (pinned by `package.json`).
- No provider credentials are required to explore MOCK mode.

### Windows PowerShell

```powershell
git clone --branch assignment-3-interactive-demo https://github.com/aman07052005/OpenCrewBot.git
cd OpenCrewBot
pnpm install --frozen-lockfile
Copy-Item .env.example .env
pnpm dev
```

### Linux or macOS

```bash
git clone --branch assignment-3-interactive-demo https://github.com/aman07052005/OpenCrewBot.git
cd OpenCrewBot
pnpm install --frozen-lockfile
cp .env.example .env
pnpm dev
```

Open <http://127.0.0.1:3000>. If `.env` already exists, keep it and add or edit only the settings needed. Local development binds to loopback by default. The application stores local data under `./data` unless `OPENCREWBOT_DATA_DIR` is set.

### Optional local LIVE model with Ollama

Install Ollama, start it, and pull the model used in the existing local demonstration:

```bash
ollama pull qwen3:4b-instruct
ollama list
```

Add or update these values in the local, Git-ignored `.env` file:

```dotenv
OPENCREWBOT_OLLAMA_ENABLED=1
OPENCREWBOT_OLLAMA_BASE_URL=http://127.0.0.1:11434/v1
OPENCREWBOT_OLLAMA_MODELS=qwen3:4b-instruct
OPENCREWBOT_PLANNER_PROVIDER=ollama
OPENCREWBOT_PLANNER_MODEL=qwen3:4b-instruct
OPENCREWBOT_AGENT_FACTORY_PROVIDER=ollama
OPENCREWBOT_AGENT_FACTORY_MODEL=qwen3:4b-instruct
OPENCREWBOT_EXECUTION_MODE=live
```

Restart OpenCrewBot, then configure participating agents in **Models & usage** to use the local Ollama model. For the original local collaboration setup, disable external tools on participating agents and use **Ask First**. Local machine speed affects response time. Hosted LIVE models require authorized provider credentials. See [model configuration](docs/multi-model-intelligence.md) and the optional variables in [`.env.example`](.env.example).

## Testing and verification

The following results are the **latest reported project verification** and distinguish automated checks from deployed-browser checks:

| Verification type | Reported result |
| --- | --- |
| Automated regression suite | **137 passed, 0 failed.** |
| TypeScript | Passed. |
| ESLint | Passed. |
| Production build | Passed. |
| Deployment | Railway deployment reported successful. |
| Deployed browser checks | Password-free access, agent creation, MOCK conversations, multi-agent collaboration, approval handling, automatic stage progression, final synthesis, and visitor workspace isolation were browser-verified. |

These checks establish the reported build and tested product flows. They do not establish that every external provider account or hosted OAuth exchange works; see [Configuration and limitations](#configuration-and-limitations). The older detailed [assignment verification record](docs/assignment-verification.md) contains its own dated evidence and should be read with its stated scope.

To run the repository checks locally:

```bash
pnpm exec next typegen
pnpm exec tsc --noEmit
pnpm test
pnpm lint
pnpm build
```

## Configuration and limitations

- **MOCK execution** provides an immediately usable, labeled simulation without model credentials. Do not interpret its generated collaboration text as a factual external action or fresh research.
- **Deterministic skill computation** uses the input supplied to a registered local handler. Financial Modelling and Data Analysis calculate from that data; Market Research and Lead Generation can only organize supplied evidence or records and otherwise identify gaps.
- **LIVE model execution** calls a configured model using authorized provider credentials. It is separate from MOCK and requires credentials for the chosen provider.
- **Real integrations** require the visitor's own authorization or provider credentials. Hosted OAuth/provider calls have not been fully verified end to end. External authorization is separate from an OpenCrewBot login, which the public app does not require.
- Public visitor data, runtime state, memory, and credentials are scoped to each visitor workspace. The existing private deployment retains its private database and Nginx authentication.
- No claim of completed market research should be inferred from a simulated workflow. The registered market and competitor skills require supplied evidence and do not themselves perform fresh web research.
- Keep environment secrets and credentials out of source control and README examples. Never publish API keys or encryption secrets.

## Supporting documentation

- [Architecture and component map](docs/architecture.md)
- [Assignment verification record](docs/assignment-verification.md)
- [Reviewer demo guide](docs/demo-guide.md)
- [Chief of Staff](docs/chief-of-staff.md)
- [Agent Factory](docs/agent-factory.md)
- [Collaboration](docs/collaboration.md)
- [Execution engine](docs/execution-engine.md)
- [Skills and tools](docs/skills-and-tools.md)
- [Permissions and approvals](docs/permissions-and-approvals.md)
- [Persistent memory](docs/persistent-memory.md)
- [Scheduled workflows](docs/scheduled-workflows.md)
- [Integrations](docs/integrations.md)
- [Multi-model intelligence](docs/multi-model-intelligence.md)
- [Module J acceptance notes](docs/module-j-acceptance.md)
- [Sample data for Data Analysis](docs/skills-sample.csv)

## Upstream attribution and license

OpenCrewBot originated at [Studio1-OSS/OpenCrewBot](https://github.com/Studio1-OSS/OpenCrewBot). This repository retains and extends that project under the MIT License; see [`LICENSE`](LICENSE). Assignment 3 additions are described above and in the supporting documentation. Third-party dependencies and connected provider services remain subject to their own licenses and terms. This repository does not include model weights, provider credentials, or private deployment data.
