---
sidebar_position: 30
title: AI-Assisted Development
---

If you're using an AI coding agent to build a DBOS application, install the DBOS agent skills so it has the latest information on DBOS.

You may also want to use the [DBOS MCP server](../integrations/mcp.md) so your model can directly access your application's workflows and steps.

## DBOS Agent Skills

[Agent Skills](https://agentskills.io/home) help developers use AI agents to add DBOS durable workflows to their applications.
DBOS provides open-source skills you can check out [here](https://github.com/dbos-inc/agent-skills).

To install them into your coding agent, run:

```
npx skills add dbos-inc/agent-skills
```

The [Skills CLI](https://skills.sh/) is compatible with most coding agents, including Claude Code, Codex, Antigravity, and Cursor.
