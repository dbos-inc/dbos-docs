---
sidebar_position: 30
title: AI-Assisted Development
description: Use AI coding agents to build reliable Go applications with DBOS and Postgres.
---

If you're using an AI coding agent to build a DBOS application, install the DBOS agent skills so it has the latest information on DBOS.

You may also want to use the [DBOS MCP server](../integrations/mcp.md) so your model can directly access your application's workflows and steps.

## DBOS Agent Skills

[Agent Skills](https://agentskills.io/home) help developers use AI agents to add DBOS durable workflows to their applications.
DBOS provides open-source skills you can check out [here](https://github.com/dbos-inc/agent-skills), including `dbos-golang` for the Go SDK.

To install them into your coding agent, run:

```
npx skills add dbos-inc/agent-skills
```

The [Skills CLI](https://skills.sh/) is compatible with most coding agents, including Claude Code, Codex, Antigravity, and Cursor.

## Example Prompts

After installing the skills, ask your coding agent to use DBOS. For example:

**Build a new durable app:**

```text
Use DBOS to build a Go HTTP service that processes payment refunds in a
durable workflow. Check the order, call the payment provider, and update
the order status as separate DBOS steps, and make sure interrupted
refunds resume automatically when the service restarts.
```

**Add DBOS to an existing app:**

```text
Add DBOS to this Go application. Wrap the image-processing pipeline in a
DBOS workflow, run each image through a DBOS queue with a worker
concurrency of 4, and make the call to the thumbnail service a step
with retries.
```

**Update an existing queue during a rolling deployment:**

```text
Raise the image queue's worker concurrency from 4 to 8. We call
RegisterQueue before Launch, so the first process of a new version
gets a handle with the persisted value of 4. The default policy leaves
the queue unchanged because the new version becomes the latest only
at Launch. Move registration after Launch and verify that the returned
handle reports 8 on the first process.
```

For other ways to apply a change, including `dbos.WithQueueOnConflict(dbos.QueueConflictAlwaysUpdate)` and the queue's `Set*` methods, see [Reconfiguring Queues](./tutorials/queue-tutorial.md#reconfiguring-queues).

## Learn More

For general coding agent setup, MCP integration, and AI-readable documentation (`llms.txt` and Markdown versions of every page), see [Develop with AI](../develop-with-ai.md).
