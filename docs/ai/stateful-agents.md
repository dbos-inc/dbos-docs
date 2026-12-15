---
sidebar_position: 15
title: Long-Lived, Stateful Agents
description: Build long-lived AI agents that remember everything across conversations and process their messages one at a time, using DBOS durable objects.
hide_table_of_contents: false
---

A single durable workflow is a good fit for one agent run.
But many agents are **long-lived**: a chat assistant for each user, a support agent for each customer, or a monitor that watches a data source for weeks.
These agents need to remember past conversations, handle a stream of messages from users and tools, and sometimes wake up on their own.
Building them from individual workflows means also building somewhere to store each agent's memory, a way to address each agent, and a way to stop concurrent messages from overwriting each other's changes.

[Durable objects](../python/tutorials/durable-objects.md) give you all of this.
A durable object is like a normal programming object, with state and methods, except that its **state** is stored in your database and its **methods** are durable workflows.
Each agent is one instance, addressed by an ID you choose, such as a user or session ID.

## Agents as Durable Objects

Here's a chat agent implemented as a durable object.
Each instance stores its conversation history in its state, and each message runs as a workflow:

```python
from dbos import DBOS, DurableObject

@DBOS.durable_object("Agent")
class Agent(DurableObject):
    def __init__(self) -> None:
        self.llm = make_llm_client()

    @DBOS.workflow()
    def on_message(self, text: str) -> str:
        history = self.state.get("history", default=[])
        reply = self.call_llm(history + [text])
        self.state.set("history", history + [text, reply])
        return reply

    @DBOS.step()
    def call_llm(self, messages: list[str]) -> str:
        return self.llm.complete(messages)
```

To talk to an agent, get a reference to it by its ID and call its methods:

```python
agent = Agent.ref("user-42")
reply = agent.on_message("hello")
```

There's no need to create an agent first: an instance exists as soon as you call one of its methods or write to its state.
Because `on_message` is a workflow, if the agent is interrupted mid-reply, it recovers from its last completed step, with its memory intact.

## Agent Memory

An agent's [state](../python/tutorials/durable-objects.md#durable-object-state) persists across all its workflows, so it can hold anything the agent should remember: conversation history, user preferences, or what the agent has already done.
State is a set of keys and values, so you can split memory across keys and read and write only what you need.
You can also read an agent's state from outside any workflow, for example to show a conversation in your UI:

```python
@app.get("/history/{user_id}")
def get_history(user_id: str) -> list[str]:
    return Agent.ref(user_id).state.get("history", default=[])
```

When a workflow reads state, the read is checkpointed, so a recovered workflow sees exactly what it saw before.
If an agent's memory is large, read it inside the step that sends it to the LLM instead, so it isn't copied into every workflow's checkpoints.

## Handling One Message at a Time

If two messages arrive for the same agent at once, two workflows could each read the conversation history, add to it, and write it back, losing one of the updates.
To process each agent's messages one at a time, send them through a [mailbox](../python/tutorials/durable-objects.md#processing-one-message-at-a-time): a queue partitioned on the agent's ID with a concurrency of one per partition.
Each agent then handles its messages in order, while different agents run in parallel:

```python
from dbos import SetEnqueueOptions

DBOS.register_queue("agent_mailbox", partition_concurrency=1)

def send_message(user_id: str, text: str) -> str:
    agent = Agent.ref(user_id)
    with SetEnqueueOptions(queue_partition_key=agent.object_id):
        handle = DBOS.enqueue_workflow("agent_mailbox", agent.on_message, text)
    return handle.get_result()
```

## Agents That Wake Up on Their Own

Some agents act without being asked, for example to check for new information every morning.
You can give each agent its own cron [schedule](../python/tutorials/durable-objects.md#scheduling-and-debouncing) that runs one of its methods, enqueued in its mailbox:

```python
@DBOS.durable_object("Agent")
class Agent(DurableObject):
    @DBOS.workflow()
    def on_tick(self, scheduled_at: datetime, context: Any) -> None:
        ...

agent = Agent.ref("user-42")
DBOS.create_schedule(
    schedule_name="agent-user-42-daily",
    workflow_fn=agent.on_tick,
    schedule="0 8 * * *",
    queue_name="agent_mailbox",
    queue_partition_key=agent.object_id,
)
```

You can also [debounce](../python/tutorials/durable-objects.md#scheduling-and-debouncing) an agent's methods, for example to respond only once a user stops typing.

## Seeing What an Agent Is Doing

Because an agent's methods are workflows, DBOS already knows what each agent is doing.
To show it, for example in your UI, list the agent's workflows by its object name and ID:

```python
running = DBOS.list_workflows(
    object_name="Agent",
    object_id="user-42",
    status=["ENQUEUED", "PENDING"],
)
```

You can see the same workflows, and every step each one took, in the [DBOS Console](../conductor/workflow-management.md).

## Retiring an Agent

When you no longer need an agent, write a method that clears its memory:

```python
@DBOS.durable_object("Agent")
class Agent(DurableObject):
    @DBOS.workflow()
    def delete(self) -> None:
        self.state.clear_all()
```

## Example

For a complete application, see [Durable Scouts](../python/examples/scouts.md): always-on agents that watch Hacker News for you, each with its own memory, schedule, and chat.
