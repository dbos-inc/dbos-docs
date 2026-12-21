---
sidebar_position: 30
title: Develop with AI
title_meta: Build Python Apps with AI Coding Agents
description: Build durable Python applications with DBOS Agent Skills, Claude Code, Cursor, Codex, and other AI coding agents.
---

If you're using an AI coding agent to build a DBOS application, install the DBOS agent skills so it has the latest information on DBOS.

You may also want to use the [DBOS MCP server](../conductor/mcp.md) so your model can directly access your application's workflows and steps.

## DBOS Agent Skills

[Agent Skills](https://agentskills.io/home) help developers use AI agents to add DBOS durable workflows to their applications.
DBOS provides open-source skills you can check out [here](https://github.com/dbos-inc/agent-skills), including `dbos-python` for the Python SDK.

To install them into your coding agent, run:

```
npx skills add dbos-inc/agent-skills
```

The [Skills CLI](https://skills.sh/) is compatible with most coding agents, including Claude Code, Codex, Antigravity, and Cursor.

## Example Prompts

After installing the skills, ask your coding agent to use DBOS. For example:

**Build a new durable app:**

```text
Use DBOS to build a Python FastAPI app with an endpoint that starts a
durable workflow to process an uploaded CSV file. Validate, transform,
and load each batch of rows into Postgres as separate DBOS steps, so
processing resumes from the last completed batch after a crash.
```

**Add DBOS to an existing app:**

```text
Add DBOS to this Python application. Turn the order-fulfillment function
into a @DBOS.workflow(), make each call to the payment and shipping APIs
a @DBOS.step() with retries, and enqueue fulfillment on a DBOS queue
with a concurrency limit of 5.
```

## Learn More

For general coding agent setup, MCP integration, and AI-readable documentation (`llms.txt` and Markdown versions of every page), see [Develop with AI Coding Agents](../develop-with-ai.md).
