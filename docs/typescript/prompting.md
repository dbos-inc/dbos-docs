---
sidebar_position: 30
title: Develop with AI
title_meta: Build TypeScript Apps with AI Coding Agents
description: Build durable TypeScript applications with DBOS Agent Skills and AI coding agents.
---

If you're using an AI coding agent to build a DBOS application, install the DBOS agent skills so it has the latest information on DBOS.

You may also want to use the [DBOS MCP server](../conductor/mcp.md) so your model can directly access your application's workflows and steps.

## DBOS Agent Skills

[Agent Skills](https://agentskills.io/home) help developers use AI agents to add DBOS durable workflows to their applications.
DBOS provides open-source skills you can check out [here](https://github.com/dbos-inc/agent-skills), including `dbos-typescript` for the TypeScript SDK.

To install them into your coding agent, run:

```
npx skills add dbos-inc/agent-skills
```

The [Skills CLI](https://skills.sh/) is compatible with most coding agents, including Claude Code, Codex, Antigravity, and Cursor.

## Example Prompts

After installing the skills, ask your coding agent to use DBOS. For example:

**Build a new durable app:**

```text
Use DBOS to build a TypeScript Express app that sends a welcome email
sequence to new users. Register a durable workflow that sends one email
per step and sleeps durably for a day between emails, so the sequence
continues correctly across restarts and deployments.
```

**Add DBOS to an existing app:**

```text
Add DBOS to this Node.js application. Convert the background job that
syncs data from our CRM into a DBOS workflow with each API page fetched
in a separate step, and run it every hour as a DBOS scheduled workflow.
```

## Learn More

For general coding agent setup, MCP integration, and AI-readable documentation (`llms.txt` and Markdown versions of every page), see [Develop with AI Coding Agents](../develop-with-ai.md).
