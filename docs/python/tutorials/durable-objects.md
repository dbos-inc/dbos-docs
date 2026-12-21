---
sidebar_position: 15
title: Durable Objects
title_meta: Durable Objects in Python for Stateful AI Agents
description: Build long-lived AI agents, user sessions, and other stateful entities in Python with DBOS durable objects, which keep their state in Postgres.
---

Durable objects are a simple way to build long-lived, addressable entities such as AI agents, user sessions, or shopping carts.
You can think of a durable object like a normal programming object: it has state and methods. However, in a durable object:

- **State** is a set of keys and values stored in Postgres. For example, if you implement a chat agent as a durable object, each instance can be one chat session, with its chat history stored in instance state.
- **Methods** are durable [workflows](./workflow-tutorial.md). You can call them directly, start them in the background, [enqueue](./queue-tutorial.md) them, [schedule](./scheduled-workflows.md) them, and [debounce](./workflow-tutorial.md#debouncing-workflows) them, just like any other workflow.

Each durable object is addressed by two names: its **object name**, which names the object type (its "class"), and its **object ID**, which identifies one instance of that type.
You don't create or destroy instances explicitly: an instance exists as soon as you call one of its methods or write to its state.
For a complete application built with durable objects, see the [Durable Scouts](../examples/scouts.md) example.

## Defining a Durable Object

To define a durable object, subclass [`DurableObject`](../reference/decorators.md#durableobject) and decorate the class with [`@DBOS.durable_object`](../reference/decorators.md#durable_object), giving it an object name.
Decorate its methods with `@DBOS.workflow` and `@DBOS.step`, just like any other workflows and steps.
For example, here's a chat agent that stores its conversation history in its state:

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

DBOS records the object name and ID of every workflow that runs on a durable object, so it can recover the workflow on the right instance.
For this to work, the object name must be unique among your durable objects and must stay the same between versions of your application.

A durable object's `__init__` takes no arguments besides `self`.
DBOS calls it every time it builds a reference to an instance, including when it recovers a workflow, so use it to set up live dependencies such as API clients, not to store data.
Store data in the object's [state](#durable-object-state) instead.
In `__init__`, `self.object_name` and `self.object_id` are already set.

Workflow methods must be instance methods.
Static and class methods can be steps, but not workflows.

## Calling a Durable Object

To get an instance of a durable object, call `ref` with its object ID:

```python
agent = Agent.ref("user-42")
```

`ref` creates a reference to the instance, from which you can call the instance's workflow methods like any other workflow:

```python
# Run the workflow and wait for its result
reply = agent.on_message("hello")

# Start the workflow in the background
handle = DBOS.start_workflow(agent.on_message, "hello")

# Enqueue the workflow
handle = DBOS.enqueue_workflow("agent_queue", agent.on_message, "hello")
```

All workflow features work on durable object methods, including [workflow IDs](./workflow-tutorial.md#workflow-ids-and-idempotency), [timeouts](./workflow-tutorial.md#workflow-timeouts), and [workflow management](./workflow-management.md).

## Durable Object State

Each instance has its own key-value state, which you access through `self.state` (or `agent.state` on a reference).
Keys are non-empty strings, and values can be anything your application's [serializer](../reference/contexts.md#custom-serialization) can serialize.

| Method | Description |
|---|---|
| `get(key, default=None)` | Return the value stored under `key`, or `default` if there is none. |
| `get_many(keys)` | Return a dictionary of the values stored under `keys`, read at one point in time. Keys with no value are left out. |
| `set(key, value)` | Store `value` under `key`, replacing any previous value. |
| `set_many(values)` | Store every key and value in a dictionary in one transaction, so readers see all of them or none. |
| `clear(key)` | Remove the value stored under `key`, if any. |
| `clear_all()` | Remove all of the instance's state. |
| `keys()` | Return the keys that have values, in sorted order. |

Each method has an async version (`get_async`, `set_async`, and so on) for use in [coroutine workflows](./workflow-tutorial.md#coroutine-async-workflows).

When you access state from a workflow, each operation is checkpointed as a step.
When you access state from a step, those operations are part of the step.
You can also access state from outside any workflow, for example to show an agent's chat history in an HTTP handler:

```python
@app.get("/history/{user_id}")
def get_history(user_id: str) -> list[str]:
    return Agent.ref(user_id).state.get("history", default=[])
```

State is scoped to your application: applications that share a system database each see their own state.
State is not tied to any workflow, so deleting an object's workflows doesn't delete its state.

## Processing One Message at a Time

DBOS doesn't lock a durable object, so several workflows can run on the same instance at once, and a write replaces whatever value was stored before it.
If your methods read state, change it, and write it back, like `on_message` above, two concurrent calls on the same instance could each overwrite the other's changes.

To run one workflow at a time per instance, enqueue its methods on a [partitioned queue](./queue-tutorial.md#partitioning-queues) with a `partition_concurrency` of 1, using the object ID as the partition key.
Each instance then has its own "mailbox": workflows on one instance run one at a time and in order, while different instances run in parallel.

```python
from dbos import SetEnqueueOptions

DBOS.register_queue("agent_mailbox", partition_concurrency=1)

def send_message(user_id: str, text: str) -> str:
    agent = Agent.ref(user_id)
    with SetEnqueueOptions(queue_partition_key=agent.object_id):
        handle = DBOS.enqueue_workflow("agent_mailbox", agent.on_message, text)
    return handle.get_result()
```

## Scheduling and Debouncing

To [schedule](./scheduled-workflows.md) a workflow method, pass the method of a reference to [`DBOS.create_schedule`](../reference/contexts.md#create_schedule).
The method must take the usual scheduled workflow arguments, `scheduled_at` and `context`.
To run the scheduled workflows in the instance's mailbox, also pass the queue and the object ID as the partition key:

```python
from datetime import datetime
from typing import Any

@DBOS.durable_object("Agent")
class Agent(DurableObject):
    @DBOS.workflow()
    def on_tick(self, scheduled_at: datetime, context: Any) -> None:
        ...

agent = Agent.ref("user-42")
DBOS.create_schedule(
    schedule_name="agent-user-42-tick",
    workflow_fn=agent.on_tick,
    schedule="*/5 * * * *",
    queue_name="agent_mailbox",
    queue_partition_key=agent.object_id,
)
```

To [debounce](./workflow-tutorial.md#debouncing-workflows) a workflow method, create a debouncer for the method of the class, then pass the reference as the first argument of each `debounce` call.
Each instance is debounced separately:

```python
from dbos import Debouncer, SetEnqueueOptions

debouncer = Debouncer.create(Agent.on_message, queue="agent_mailbox")

def on_user_typing(user_id: str, draft: str) -> None:
    agent = Agent.ref(user_id)
    with SetEnqueueOptions(queue_partition_key=agent.object_id):
        debouncer.debounce("typing", 5, agent, draft)
```

## Finding an Object's Workflows

You can list the workflows that ran on a durable object type or instance by passing `object_name` and `object_id` to [`DBOS.list_workflows`](../reference/contexts.md#list_workflows) or [`DBOS.list_queued_workflows`](../reference/contexts.md#list_queued_workflows):

```python
workflows = DBOS.list_workflows(object_name="Agent", object_id="user-42")
```

Each workflow's [status](../reference/contexts.md#workflow-status) records the `object_name` and `object_id` it ran on.

To call a durable object from outside your application, enqueue its method with a [DBOS Client](../reference/client.md#enqueue), passing the object name and ID:

```python
client.enqueue(
    {
        "queue_name": "agent_mailbox",
        "workflow_name": "Agent.on_message",
        "object_name": "Agent",
        "object_id": "user-42",
        "queue_partition_key": "user-42",
    },
    "hello",
)
```

## Deleting an Object

Because instances exist implicitly, there's no call that deletes one.
You can write a method that deletes an instance's state:

```python
@DBOS.durable_object("Agent")
class Agent(DurableObject):
    @DBOS.workflow()
    def delete(self) -> None:
        self.state.clear_all()
```
