---
sidebar_position: 30
title: Develop with AI
title_meta: Build Rust Apps with AI Coding Agents
description: Build durable Rust applications with DBOS Agent Skills and automatic workflow recovery.
---

If you're using an AI coding agent to build a DBOS application, install the DBOS agent skills so it has the latest information on DBOS for Rust.

## DBOS Agent Skills

[Agent Skills](https://agentskills.io/home) help developers use AI agents to add DBOS durable workflows to their applications.
DBOS provides open-source skills you can check out [here](https://github.com/dbos-inc/agent-skills), including `dbos-rust` for the Rust SDK.

To install them into your coding agent, run:

```
npx skills add dbos-inc/agent-skills
```

The [Skills CLI](https://skills.sh/) is compatible with most coding agents, including Claude Code, Codex, Antigravity, and Cursor.

## Example Prompts

After installing the skills, ask your coding agent to use DBOS. For example:

**Build a new durable app:**

```text
Use DBOS to build a Rust service with Tokio that ingests webhook events
and processes each one in a durable workflow. Validate the event,
call the downstream API, and record the result as separate DBOS steps,
so events are processed exactly once even if the service crashes.
```

**Add DBOS to an existing app:**

```text
Add DBOS to this Rust application. Turn the batch export function into a
DBOS workflow that exports each table in its own step, and enqueue
exports on a DBOS queue so no more than 3 run at once.
```

## Learn More

For general coding agent setup and AI-readable documentation (`llms.txt` and Markdown versions of every page), see [Develop with AI Coding Agents](../develop-with-ai.md).
