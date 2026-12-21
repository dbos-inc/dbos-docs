---
sidebar_position: 15
title: Durable Objects
title_meta: Durable Objects in Go for Stateful AI Agents
description: Build long-lived AI agents, user sessions, and other stateful entities in Go with DBOS durable objects, whose methods run as durable workflows.
---

Durable objects are a simple way to build long-lived, addressable entities such as AI agents, user sessions, or shopping carts.
Like a Go struct, a durable object has state and methods.

- **State** is a set of keys and values stored in the system database. For example, each instance of a chat agent can store the history of one conversation.
- **Methods** are durable [workflows](./workflow-tutorial.md). You can run them in the background, [enqueue](./queue-tutorial.md) them, [schedule](./scheduled-workflows.md) them, and [debounce](./workflow-tutorial.md#debouncing) them.

Each durable object has an **object name** that identifies its type and an **object ID** that identifies one instance of that type.
You don't need to create or destroy instances explicitly.

## Defining a Durable Object

Embed `dbos.DurableObject` in a struct and define its workflows as methods with pointer receivers.
For example, this chat agent appends each incoming message to its history and returns the number of messages so far.

```go
type Agent struct {
    dbos.DurableObject
}

func (a *Agent) OnMessage(ctx dbos.Context, text string) (int, error) {
    history, _, err := dbos.GetObjectState[[]string](ctx, a, "history")
    if err != nil {
        return 0, err
    }
    history = append(history, text)
    if err := dbos.SetObjectState(ctx, a, "history", history); err != nil {
        return 0, err
    }
    return len(history), nil
}
```

Before `dbos.Launch`, [register the type and its workflow methods](../reference/workflows-steps.md#registerdurableobject).
Pass the method expression `(*Agent).OnMessage` so DBOS can run it on any instance.

```go
dbos.RegisterDurableObject[Agent](ctx, "Agent", nil)
dbos.RegisterObjectWorkflow(ctx, (*Agent).OnMessage, dbos.WithWorkflowName("Agent.OnMessage"))
```

DBOS records the object name and ID with every workflow so it can recover the workflow on the right instance.
Keep the object name unique within your application and stable across deployments.

## Calling a Durable Object

Call [`dbos.Ref`](../reference/workflows-steps.md#ref) with an object ID to get a reference to an instance.
Pass its method and `dbos.WithRunObject` to `dbos.RunWorkflow`.

```go
func sendMessage(ctx dbos.Context, userID, text string) (int, error) {
    agent, err := dbos.Ref[Agent](ctx, userID)
    if err != nil {
        return 0, err
    }
    handle, err := dbos.RunWorkflow(ctx, agent.OnMessage, text, dbos.WithRunObject(agent))
    if err != nil {
        return 0, err
    }
    return handle.GetResult()
}
```

Each call to `Ref` builds a new Go value without reading the database.
References with the same object name and ID share durable state.
To pass an object to another workflow, pass its ID and call `Ref` in that workflow.

## Durable Object State

Keys are non-empty strings. Values can be anything your application's [serializer](../reference/workflows-steps.md#serialization) can serialize.

| Function | Description |
| --- | --- |
| `dbos.GetObjectState[T](ctx, obj, key)` | Return the value, whether the key exists, and an error. A missing key returns the zero value of `T`, `false`, and `nil`. |
| `dbos.GetObjectStates[T](ctx, obj, keys)` | Read a slice of keys at one point in time and return a `map[string]T`. Missing keys are omitted. |
| `dbos.SetObjectState(ctx, obj, key, value)` | Store a value, replacing any previous value. |
| `dbos.SetObjectStates(ctx, obj, values)` | Store a `map[string]T` in one transaction. |
| `dbos.ClearObjectState(ctx, obj, key)` | Remove the value under the key, if any. |
| `dbos.ClearAllObjectState(ctx, obj)` | Remove all state for the instance. |
| `dbos.ObjectStateKeys(ctx, obj)` | List the instance's keys in sorted order. |

DBOS checkpoints each state operation in a workflow body as a step.
Inside a step, state operations are part of that step.
After `Launch`, you can also access state outside a workflow, for example to show a user's history in an HTTP handler.

State is scoped to your application and survives the deletion of the object's workflows.
To delete an instance's data, call `dbos.ClearAllObjectState(ctx, agent)`.

## Processing One Message at a Time

Several workflows can run on the same instance at once.
If two calls to `OnMessage` read the same history, one write can overwrite the other.
To process messages one at a time per instance, use a [partitioned queue](./queue-tutorial.md#partitioning-queues) with a partition concurrency of one.
Use the object ID as the partition key so different instances can run in parallel.

```go
mailbox, err := dbos.RegisterQueue(ctx, "agent_mailbox", dbos.WithPartitionConcurrency(1))
if err != nil {
    return err
}
handle, err := dbos.RunWorkflow(ctx, agent.OnMessage, "hello",
    dbos.WithRunObject(agent), dbos.WithQueue(mailbox),
    dbos.WithQueuePartitionKey(agent.ObjectID()))
```

## Scheduling and Debouncing

To [schedule](./scheduled-workflows.md) a method that takes a scheduled workflow input, set `ObjectName` and `ObjectID` in [`ScheduleSpec`](../reference/methods.md#schedulespec).
Set `Workflow` to the method expression, for example `(*Agent).OnTick`. From a client, set `WorkflowName` to its registered name.
To run it on the same queue, set `QueueName` and `QueuePartitionKey` as well.

When [debouncing](./workflow-tutorial.md#debouncing) a method, pass `dbos.WithRunObject(agent)` to `Debounce`.
From a `DebouncerClient`, pass `dbos.WithDebounceObject("Agent", "user-42")`.
DBOS debounces calls separately for each instance.

## Finding an Object's Workflows

Filter [`ListWorkflows`](../reference/methods.md#listworkflows) by object name and ID.
Each workflow's status includes its `ObjectName` and `ObjectID`.

```go
workflows, err := dbos.ListWorkflows(ctx,
    dbos.WithFilterObjectName("Agent"), dbos.WithFilterObjectID("user-42"))
```

To call a method from outside your application, [enqueue](../reference/methods.md#withenqueueobject) it with a [DBOS client](../reference/dbos-context.md#newclient).

```go
handle, err := dbos.Enqueue[int](client, "agent_mailbox", "Agent.OnMessage", "hello",
    dbos.WithEnqueueObject("Agent", "user-42"),
    dbos.WithEnqueueQueuePartitionKey("user-42"))
```

Durable objects are unavailable on a [sharded system database](./sharding.md).
