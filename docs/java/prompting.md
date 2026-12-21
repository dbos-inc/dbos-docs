---
sidebar_position: 30
title: Develop with AI
title_meta: Build Java Apps with AI Coding Agents
description: Build durable Java workflows with DBOS Agent Skills and AI coding agents.
---

If you're using an AI coding agent to build a DBOS application, install the DBOS agent skills so it has the latest information on DBOS.

You may also want to use the [DBOS MCP server](../conductor/mcp.md) so your model can directly access your application's workflows and steps.

## DBOS Agent Skills

[Agent Skills](https://agentskills.io/home) help developers use AI agents to add DBOS durable workflows to their applications.
DBOS provides open-source skills you can check out [here](https://github.com/dbos-inc/agent-skills), including `dbos-java` for the Java SDK.

To install them into your coding agent, run:

```
npx skills add dbos-inc/agent-skills
```

The [Skills CLI](https://skills.sh/) is compatible with most coding agents, including Claude Code, Codex, Antigravity, and Cursor.

## Example Prompts

After installing the skills, ask your coding agent to use DBOS. For example:

**Build a new durable app:**

```text
Use DBOS to build a Spring Boot service that onboards new customers in a
durable workflow. Create the account, provision resources, and send a
confirmation email as separate DBOS steps, and make sure onboarding
resumes from the last completed step if the service crashes.
```

**Add DBOS to an existing app:**

```text
Add DBOS to this Java application. Convert the nightly report job into a
DBOS scheduled workflow, generate each report section in its own step,
and fan out section generation on a DBOS queue.
```

## Learn More

For general coding agent setup, MCP integration, and AI-readable documentation (`llms.txt` and Markdown versions of every page), see [Develop with AI Coding Agents](../develop-with-ai.md).
