---
title: Develop with AI Coding Agents
sidebar_label: Develop with AI
description: >-
  Build durable applications with DBOS using Claude Code,
  Cursor, Codex, and other AI coding agents. Install DBOS
  Agent Skills, access AI-ready documentation, and debug
  workflows with MCP.
---

You can use AI coding agents such as Claude Code, Cursor, Codex, and Antigravity to build DBOS applications, or to add DBOS durable workflows to applications you already have.
This page shows you how to give your coding agent up-to-date knowledge of DBOS, how to point it at AI-readable documentation, and how to connect it to your running workflows for debugging.

:::info
This page is about using AI coding agents to **develop** DBOS applications.
If you want to make your own AI agents reliable with DBOS, see [Build Durable AI Agents](#build-durable-ai-agents).
:::

## Install DBOS Agent Skills

[Agent Skills](https://agentskills.io/home) are packages of instructions and reference material that coding agents load when they work on a matching task.
DBOS provides [open-source agent skills](https://github.com/dbos-inc/agent-skills) that teach your coding agent how to write DBOS workflows, steps, and queues correctly, using the latest DBOS APIs.

To install them into your coding agent, run:

```shell
npx skills add dbos-inc/agent-skills
```

The [Skills CLI](https://skills.sh/) is compatible with most coding agents, including Claude Code, Codex, Antigravity, and Cursor.

The repository includes a skill for each DBOS SDK:

| Skill | SDK |
| --- | --- |
| `dbos-python` | [DBOS Python](./python/programming-guide.md) |
| `dbos-typescript` | [DBOS TypeScript](./typescript/programming-guide.md) |
| `dbos-golang` | [DBOS Go](./golang/programming-guide.md) |
| `dbos-java` | [DBOS Java](./java/programming-guide.md) |
| `dbos-rust` | [DBOS Rust](./rust/programming-guide.md) |
| `dbos-conductor-self-hosting` | [Self-hosted DBOS Conductor](./conductor/self-hosting/hosting-conductor.md) |

## Start Building

Once the skills are installed, describe what you want to build and ask your coding agent to use DBOS.
Here are some example prompts:

**Build a new durable application:**

```text
Use DBOS to build a Python FastAPI app that processes uploaded documents
in a durable workflow. Each document should be parsed, embedded, and
stored in Postgres as separate steps, so that if the app crashes,
processing resumes from the last completed step.
```

**Add DBOS to an existing application:**

```text
Add DBOS durable workflows to this application. Turn the checkout flow
into a DBOS workflow, make each external API call (payment, inventory,
email) a step, and make sure the app recovers interrupted checkouts
on restart.
```

**Replace a fragile background job system:**

```text
Replace our Redis-based background job queue with a DBOS queue backed by
our existing Postgres database. Limit the queue to 10 concurrent jobs and
add a scheduled workflow that cleans up expired records every night.
```

## Language-Specific Guides

Each DBOS SDK has its own AI-assisted development page with language-specific setup notes and example prompts:

- [AI-Assisted Python Development](./python/prompting.md)
- [AI-Assisted TypeScript Development](./typescript/prompting.md)
- [AI-Assisted Go Development](./golang/prompting.md)
- [AI-Assisted Java Development](./java/prompting.md)
- [AI-Assisted Rust Development](./rust/prompting.md)

## Debug Applications with MCP

The [DBOS MCP server](./integrations/mcp.md) gives your coding agent tools to inspect and manage the workflows of applications connected to [DBOS Conductor](./conductor/overview.md).
With it, your agent can list workflows, look at the steps of a failed workflow and their outputs, and cancel, resume, or fork workflows.
This helps your agent debug issues in development and production directly from real workflow data.

For setup instructions and the full list of tools, see [DBOS MCP Server](./integrations/mcp.md).

## Documentation for AI Agents

The DBOS documentation is available in formats designed for AI agents and LLMs, following the [llms.txt](https://llmstxt.org/) convention:

| Resource | Description |
| --- | --- |
| [`llms.txt`](https://docs.dbos.dev/llms.txt) | A structured index of the documentation, organized by topic and programming language, with links to Markdown versions of each page. |
| [`llms-full.txt`](https://docs.dbos.dev/llms-full.txt) | The full text of the documentation in a single file. |
| Markdown pages | Every documentation page is available as Markdown by adding `.md` to its URL, for example [`https://docs.dbos.dev/python/tutorials/workflow-tutorial.md`](https://docs.dbos.dev/python/tutorials/workflow-tutorial.md). You can also open the Markdown version of any page with the **View as Markdown** link at the top of the page. |

To give your agent DBOS context without installing skills, paste the `llms.txt` URL into your prompt and ask the agent to read the pages it needs.

## Build Durable AI Agents

If you're building your own AI agents, DBOS makes them reliable, observable, and resilient to failures.
Durable workflows let agents resume after crashes from the last completed step, run many tasks in parallel, wait for human input, and stream results to clients.

To learn more, see:

- [AI Quickstart](./ai/ai-quickstart.md)
- [Integrations](./integrations/openai-agents.md) with agent frameworks such as the OpenAI Agents SDK, Pydantic AI, LlamaIndex, Google ADK, and the Vercel AI SDK
