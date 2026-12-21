---
sidebar_position: 10
title: AI Quickstart
description: Make AI agents recover from crashes and restarts with DBOS durable workflows, in plain Python or TypeScript or with Pydantic AI, OpenAI Agents, and other frameworks.
hide_table_of_contents: true
---

You can integrate DBOS durable workflows with your AI agents (or other AI systems) to make them reliable, observable, and resilient to failures.
Rather than bolting on ad-hoc retry logic, DBOS workflows give you one consistent model for ensuring your agents can recover from any failure from exactly where they left off.

In particular, integrating DBOS to your agents gives you:

- [**Resilience to failure**](../python/tutorials/workflow-tutorial.md): Automatically recover your agents from server restarts, process crashes, network hiccups or outages, and other unexpected events.
- [**Observability and reproducibility**](./debugging.md): Monitor your agentic workflows in real time. If they exhibit unexpected behavior, use saved workflow progress to reproduce it in a development environment to identify and fix the root cause.
- [**Long-lived, stateful agents**](./stateful-agents.md): Build agents that live indefinitely, remember everything across conversations, and process their messages one at a time, using durable objects.
- [**Support for long-running agents and human-in-the-loop**](./hitl.md): Build agents that run for hours, days, or weeks (potentially waiting for human responses) and seamlessly recover from any interruption.
- [**Durable streaming**](./streaming.md): Stream output from your agents as it's generated to build interactive or conversational flows that recover from any failure.
- [**Parallel, scalable, and distributed agents**](./distributing-agents.md): Use durable queues to build agents with parallel tool calls or tasks, potentially distributing it across many servers with managed flow control.

## Get Started

You can integrate DBOS into an agent built in regular Python or TypeScript, or use native integrations with popular agentic frameworks like [Pydantic AI](https://ai.pydantic.dev/durable_execution/dbos), [LlamaIndex](https://developers.llamaindex.ai/python/llamaagents/workflows/dbos/), [OpenAI Agents SDK](https://openai.github.io/openai-agents-python/running_agents/#dbos), [Google ADK](https://adk.dev/integrations/dbos/), and the [Vercel AI SDK](https://ai-sdk.dev/).

<LargeTabs groupId="language"  queryString="language">
<LargeTabItem value="python" label="Python">

### 1. Install DBOS
`pip install` DBOS into your application.

```shell
pip install dbos
```

### 2. Configure and Launch DBOS

Add these lines of code to your agent's main function.
They initialize DBOS when your agentic application starts.

```python
import os
from dbos import DBOS, DBOSConfig

config: DBOSConfig = {
    "name": "my-app",
    "application_version": "0.1.0",
    "system_database_url": os.environ.get("DBOS_SYSTEM_DATABASE_URL"),
}
DBOS(config=config)
DBOS.launch()
```

:::info
DBOS uses a database to durably store workflow and step state.
By default, it uses SQLite, which requires no configuration.
For production use, we recommend connecting your DBOS application to a Postgres database.
When you're ready for production, you can connect this initialization code to Postgres by setting the `DBOS_SYSTEM_DATABASE_URL` environment variable to a connection string to your Postgres database.
:::

### 3. Annotate Workflows and Steps

Next, annotate your main agentic loop as a durable workflow and each LLM and tool call it makes as a step.
This causes DBOS to checkpoint the progress of your agent in your database so it can recover from any failure.

For instance, in the [deep research agent example](../python/examples/hacker-news-agent.md), here is the main agentic loop:

```python
@DBOS.workflow()
def agentic_research_workflow(topic: str, max_iterations: int = 3):
    """
    This agent starts with a research topic then:
    1. Searches Hacker News for information on that topic.
    2. Iteratively searches related topics, collecting information.
    3. Makes decisions about when to continue.
    4. Synthesizes findings into a final report.
    """
    ...
```

And here is an example step, an LLM call to evaluate results:

```python
@DBOS.step()
def evaluate_results_step(
    topic: str,
    query: str,
    stories: List[Dict[str, Any]],
    comments: Optional[List[Dict[str, Any]]] = None,
) -> EvaluationResult:
    """LLM evaluates search results and extracts insights."""
    ...
```

To learn more about how to build with DBOS Python, check out the [Python docs](../python/programming-guide.md).

</LargeTabItem>
<LargeTabItem value="typescript" label="TypeScript">

### 1. Install DBOS
`npm install` DBOS into your application.

```shell
npm install @dbos-inc/dbos-sdk@latest
```

### 2. Configure and Launch DBOS

Add these lines of code to your agent's main function.
They initialize DBOS when your agentic application starts.

```typescript
import { DBOS } from "@dbos-inc/dbos-sdk";

DBOS.setConfig({
  "name": "my-app",
  "applicationVersion": "0.1.0",
  "systemDatabaseUrl": process.env.DBOS_SYSTEM_DATABASE_URL,
});
await DBOS.launch();
```

:::info
DBOS uses a database to durably store workflow and step state.
By default, it uses a Postgres database.
You can start Postgres locally with `npx dbos postgres start`, or set the `DBOS_SYSTEM_DATABASE_URL` environment variable to a connection string to an existing Postgres database.
:::

### 3. Register Workflows and Steps

Next, register your main agentic loop as a durable workflow and run each LLM and tool call as a step.
This causes DBOS to checkpoint the progress of your agent in your database so it can recover from any failure.

For instance, in the [deep research agent example](../typescript/examples/hacker-news-agent.md), here is the main agentic loop, registered as a workflow:

```typescript
async function agenticResearchWorkflowFunction(
  topic: string,
  maxIterations: number,
): Promise<ResearchResult> {
    ...
}
export const agenticResearchWorkflow = DBOS.registerWorkflow(
  agenticResearchWorkflowFunction,
);
```

And here is an example step, an LLM call to evaluate results:

```typescript
const evaluation = await DBOS.runStep(
  () => evaluateResults(topic, query, stories, comments),
  { name: "evaluateResults" },
);
```

To learn more about how to build with DBOS TypeScript, check out the [TypeScript docs](../typescript/programming-guide.md).

</LargeTabItem>
<LargeTabItem value="pydantic" label="Pydantic AI">

### 1. Install Pydantic AI with DBOS

Install Pydantic AI with the DBOS optional dependency.

```shell
pip install pydantic-ai[dbos]
```

### 2. Configure DBOS and Wrap Your Agent

Import and configure DBOS, then wrap your Pydantic AI agent in a `DBOSAgent` for durable execution.
`DBOSAgent` automatically wraps your agent's run loop as a DBOS workflow and model requests and MCP communication as DBOS steps.

```python
import asyncio
# highlight-next-line
from dbos import DBOS, DBOSConfig

from pydantic_ai import Agent
# highlight-next-line
from pydantic_ai.durable_exec.dbos import DBOSAgent

# highlight-start
dbos_config: DBOSConfig = {
    'name': 'pydantic_dbos_agent',
    'application_version': '0.1.0',
    'system_database_url': 'sqlite:///dbostest.sqlite',
}
DBOS(config=dbos_config)
#highlight-end

agent = Agent(
    'gpt-5',
    instructions="You're an expert in geography.",
    name='geography',
)

# highlight-next-line
dbos_agent = DBOSAgent(agent)

async def main():
    # highlight-next-line
    DBOS.launch()
    result = await dbos_agent.run('What is the capital of Mexico?')
    print(result.output)

if __name__ == "__main__":
    asyncio.run(main())
```

Custom tool functions can optionally be decorated with `@DBOS.step` if they involve non-determinism or I/O.

To learn more, check out the [Pydantic AI integration guide](../integrations/pydantic-ai.md) and the [Pydantic AI docs](https://ai.pydantic.dev/durable_execution/dbos).

</LargeTabItem>
<LargeTabItem value="llamaindex" label="LlamaIndex">

### 1. Install LlamaIndex with DBOS

Install the [`llama-agents-dbos`](https://github.com/run-llama/workflows-py/tree/main/packages/llama-agents-dbos) package.

```shell
pip install llama-agents-dbos
```

### 2. Configure DBOS and Use the DBOS Runtime

Import and configure DBOS, then create a `DBOSRuntime` and pass it to your LlamaIndex workflow.
The DBOS runtime automatically persists every workflow transition so your workflow can resume exactly where it left off after any failure.

```python
import asyncio

# highlight-next-line
from dbos import DBOS, DBOSConfig
# highlight-next-line
from llama_agents.dbos import DBOSRuntime
from pydantic import Field
from workflows import Context, Workflow, step
from workflows.events import Event, StartEvent, StopEvent

# highlight-start
config: DBOSConfig = {
    "name": "llamaindex-example",
    "application_version": "0.1.0",
    "system_database_url": "sqlite:///example.sqlite",
}
DBOS(config=config)
# highlight-end


class MyResult(StopEvent):
    output: str = Field(description="Result")


class MyWorkflow(Workflow):
    @step
    async def start(self, ctx: Context, ev: StartEvent) -> MyResult:
        return MyResult(output="Hello from a durable workflow!")


# highlight-next-line
runtime = DBOSRuntime()
workflow = MyWorkflow(runtime=runtime)


async def main() -> None:
    # highlight-next-line
    await runtime.launch()
    result = await workflow.run(run_id="my-run-1")
    print(result.output)


asyncio.run(main())
```

To learn more, check out the [LlamaIndex integration guide](../integrations/llamaindex.md) and the [LlamaIndex docs](https://developers.llamaindex.ai/python/llamaagents/workflows/dbos/).

</LargeTabItem>
<LargeTabItem value="openai" label="OpenAI Agents SDK">

### 1. Install DBOS and the OpenAI Agents Integration

Install DBOS and the [durable OpenAI agents integration](https://github.com/dbos-inc/dbos-openai-agents).

```shell
pip install dbos dbos-openai-agents
```

### 2. Configure DBOS and Wrap Your Agent

Use `DBOSRunner` as a drop-in replacement for `Runner` and annotate your agent's workflow and tool calls with DBOS decorators.

```python
import asyncio
from agents import Agent, function_tool
# highlight-start
from dbos import DBOS, DBOSConfig
from dbos_openai_agents import DBOSRunner
#highlight-end

@function_tool
# highlight-next-line
@DBOS.step()
async def get_weather(city: str) -> str:
    """Get the weather for a city."""
    return f"Sunny in {city}"

agent = Agent(name="weather", tools=[get_weather])

# highlight-start
@DBOS.workflow()
async def run_agent(user_input: str) -> str:
    result = await DBOSRunner.run(agent, user_input)
    return str(result.final_output)
# highlight-end


async def main():
    # highlight-start
    config: DBOSConfig = {
        "name": "my-agent",
        "application_version": "0.1.0",
        "system_database_url": 'sqlite:///my_agent.sqlite',
    }
    DBOS(config=config)
    DBOS.launch()
    # highlight-end
    output = await run_agent("How is the weather in San Francisco")
    print(output)


if __name__ == "__main__":
    asyncio.run(main())
```

To learn more, check out the [OpenAI Agents SDK integration guide](../integrations/openai-agents.md) and the [OpenAI Agents SDK documentation](https://openai.github.io/openai-agents-python/running_agents/#dbos).

</LargeTabItem>
<LargeTabItem value="google-adk" label="Google ADK">

### 1. Install DBOS and the Google ADK Integration

Install DBOS and the [durable Google ADK agents integration](https://github.com/dbos-inc/dbos-google-adk).

```shell
pip install dbos dbos-google-adk
```

### 2. Configure DBOS and Wrap Your Agent

Add `DBOSPlugin` to your `Runner` and annotate your agent's workflow and tool calls with DBOS decorators.

```python
import asyncio
import logging

# highlight-start
from dbos import DBOS, DBOSConfig
from dbos_google_adk import DBOSPlugin
# highlight-end
from google.adk.agents import LlmAgent
from google.adk.runners import Runner
from google.adk.sessions import InMemorySessionService
from google.genai import types

# Decorate tool calls with @DBOS.step() for durable execution
# highlight-next-line
@DBOS.step()
async def get_weather(city: str) -> str:
    """Get the weather for a city."""
    return f"Sunny in {city}"

agent = LlmAgent(name="weather", model="gemini-flash-latest", tools=[get_weather])
runner = Runner(
    app_name="my-agent",
    agent=agent,
    # highlight-next-line
    plugins=[DBOSPlugin()],
    session_service=InMemorySessionService(),
)

# Drive the agent from a DBOS workflow for durable execution
# highlight-next-line
@DBOS.workflow()
async def run_agent(user_id: str, session_id: str, message: str) -> str:
    new_message = types.Content(role="user", parts=[types.Part.from_text(text=message)])
    async for event in runner.run_async(
        user_id=user_id, session_id=session_id, new_message=new_message
    ):
        if event.is_final_response():
            return event.content.parts[0].text
    return ""


async def main():
    # highlight-start
    # DBOS checkpoints to SQLite by default. Postgres is recommended for production.
    config: DBOSConfig = {"name": "my-agent", "application_version": "0.1.0", "system_database_url": "sqlite:///dbostest.sqlite"}
    DBOS(config=config)
    DBOS.launch()
    # highlight-end

    await runner.session_service.create_session(
        app_name="my-agent", user_id="u", session_id="s"
    )
    print(await run_agent("u", "s", "How is the weather in San Francisco?"))


if __name__ == "__main__":
    asyncio.run(main())
```

To learn more, check out the [Google ADK integration guide](../integrations/google-adk.md) and the [Google ADK documentation](https://adk.dev/integrations/dbos).

</LargeTabItem>
<LargeTabItem value="vercel-ai" label="Vercel AI SDK">

### 1. Install DBOS and the Vercel AI Integration

Install DBOS and the [Vercel AI SDK integration](https://www.npmjs.com/package/@dbos-inc/vercel-ai).

```shell
npm install @dbos-inc/vercel-ai @dbos-inc/dbos-sdk ai
```

### 2. Wrap Your Model and Run Your Agent in a Workflow

Wrap your model with `durableCalls` middleware so every model call is checkpointed, then register your agent's generation loop as a DBOS workflow.
DBOS checkpoints the progress of your agent in your database so it can recover from any failure, replaying completed model calls from their checkpoints instead of re-contacting the provider.

```typescript
// highlight-start
import { DBOS } from '@dbos-inc/dbos-sdk';
import { durableCalls } from '@dbos-inc/vercel-ai';
// highlight-end
import { generateText, wrapLanguageModel } from 'ai';
import { openai } from '@ai-sdk/openai';

// Wrap your model so every model call is checkpointed in Postgres
// highlight-next-line
const model = wrapLanguageModel({
  model: openai('gpt-5'),
  // highlight-next-line
  middleware: durableCalls({ retriesAllowed: true, maxAttempts: 5 }),
});

// Register your agent's generation loop as a durable workflow
// highlight-next-line
const researchAgent = DBOS.registerWorkflow(
  async (question: string) => {
    const { text } = await generateText({
      model,
      prompt: question,
      system: 'You are a helpful research assistant.',
    });
    return text;
  },
  { name: 'researchAgent' },
);

async function main() {
  // highlight-start
  DBOS.setConfig({ name: 'my-agent', systemDatabaseUrl: process.env.DBOS_SYSTEM_DATABASE_URL });
  await DBOS.launch();
  // highlight-end
  console.log(await researchAgent('Why did the agent cross the road?'));
}

main();
```

Wrap your tools with [`durableTools`](../integrations/vercel-ai.md#durable-tools) to make their side effects durable too. The integration also supports [durable streams](../integrations/vercel-ai.md#durable-streams), [MCP tools](../integrations/vercel-ai.md#durable-mcp-tools), [subagents](../integrations/vercel-ai.md#durable-subagents), [embeddings](../integrations/vercel-ai.md#durable-embedding-models), and [image generation](../integrations/vercel-ai.md#durable-image-models).

To learn more, check out the [Vercel AI SDK integration guide](../integrations/vercel-ai.md) and the [Vercel AI SDK documentation](https://ai-sdk.dev/).

</LargeTabItem>
</LargeTabs>

## Using Coding Agents

To use coding agents such as Claude Code, Cursor, or Codex to add DBOS to your AI applications, see [Develop with AI](../develop-with-ai.md).
It covers installing the DBOS agent skills, debugging workflows with the DBOS MCP server, and AI-readable DBOS documentation.
