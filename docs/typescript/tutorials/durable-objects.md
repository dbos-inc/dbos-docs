---
sidebar_position: 15
title: Durable Objects
title_meta: Durable Objects in TypeScript for Stateful AI Agents
description: Build long-lived AI agents, user sessions, and other stateful entities in TypeScript with DBOS durable objects, which keep their state in Postgres.
---

Durable objects are a simple way to build long-lived, addressable entities such as AI agents, user sessions, or shopping carts.
You can think of a durable object like a normal programming object: it has state and methods. However, in a durable object:

- **State** is a set of keys and values stored in Postgres. For example, if you implement a chat agent as a durable object, each instance can be one chat session, with its chat history stored in instance state.
- **Methods** are durable [workflows](./workflow-tutorial.md). You can call them directly, start them in the background, [enqueue](./queue-tutorial.md) them, [schedule](./scheduled-workflows.md) them, and [debounce](./workflow-tutorial.md#debouncing-workflows) them, just like any other workflow.

Each durable object is addressed by two names: its **object name**, which names the object type (its "class"), and its **object ID**, which identifies one instance of that type.
You don't create or destroy instances explicitly: an instance exists as soon as you call one of its methods or write to its state.

## Defining a Durable Object

To define a durable object, extend [`DurableObject`](../reference/workflows-steps.md#durableobject) and decorate the class with [`@DBOS.durableObject`](../reference/workflows-steps.md#dbosdurableobject), giving it an object name.
Decorate its methods with `@DBOS.workflow` and `@DBOS.step`, just like any other workflows and steps.
For example, here's a chat agent that stores its conversation history in its state:

```typescript
import { DBOS, DurableObject } from '@dbos-inc/dbos-sdk';

@DBOS.durableObject('Agent')
class Agent extends DurableObject {
  readonly llm = makeLlmClient();

  @DBOS.workflow()
  async onMessage(text: string): Promise<string> {
    const history = (await this.state.get<string[]>('history')) ?? [];
    const reply = await this.callLlm([...history, text]);
    await this.state.set('history', [...history, text, reply]);
    return reply;
  }

  @DBOS.step()
  async callLlm(messages: string[]): Promise<string> {
    return this.llm.complete(messages);
  }
}
```

If you'd rather not use decorators, register the class and its methods with [`DBOS.registerDurableObject`](../reference/workflows-steps.md#dbosregisterdurableobject):

```typescript
class Agent extends DurableObject {
  // ...
}

DBOS.registerDurableObject(Agent, {
  name: 'Agent',
  workflows: { onMessage: {} },
  steps: { callLlm: {} },
});
```

DBOS records the object name and ID of every workflow that runs on a durable object, so it can recover the workflow on the right instance.
For this to work, the object name must be unique among your durable objects and registered classes and must stay the same between versions of your application.

A durable object's constructor takes no arguments.
DBOS calls it every time it builds a reference to an instance, including when it recovers a workflow, so use it (or field initializers, as above) to set up live dependencies such as API clients, not to store data.
Store data in the object's [state](#durable-object-state) instead.
In field initializers and after `super()`, `this.objectName` and `this.objectID` are already set.

Workflow methods must be instance methods.

## Calling a Durable Object

To get an instance of a durable object, call `ref` with its object ID:

```typescript
const agent = Agent.ref('user-42');
```

`ref` creates a reference to the instance, from which you can call the instance's workflow methods like any other workflow:

```typescript
// Run the workflow and wait for its result
const reply = await agent.onMessage('hello');

// Start the workflow in the background
const handle = await DBOS.startWorkflow(agent).onMessage('hello');

// Enqueue the workflow
const queued = await DBOS.startWorkflow(agent, { queueName: 'agent_queue' }).onMessage('hello');
```

All workflow features work on durable object methods, including [workflow IDs](./workflow-tutorial.md#workflow-ids-and-idempotency), [timeouts](./workflow-tutorial.md#workflow-timeouts), and [workflow management](./workflow-management.md).

## Durable Object State

Each instance has its own key-value state, which you access through `this.state` (or `agent.state` on a reference).
Keys are non-empty strings, and values can be anything your application's [serializer](../reference/configuration.md#custom-serialization) can serialize.
All methods are async.

| Method | Description |
|---|---|
| `get<T>(key, defaultValue?)` | Return the value stored under `key`, or `defaultValue` (`undefined` if not given) if there is none. A stored `null` is returned as `null`. |
| `getMany(keys)` | Return an object with the values stored under `keys`, read at one point in time. Keys with no value are left out. |
| `set(key, value)` | Store `value` under `key`, replacing any previous value. |
| `setMany(values)` | Store every key and value in an object in one transaction, so readers see all of them or none. |
| `clear(key)` | Remove the value stored under `key`, if any. |
| `clearAll()` | Remove all of the instance's state. |
| `keys()` | Return the keys that have values, in sorted order. |

When you access state from a workflow, each operation is checkpointed as a step.
When you access state from a step, those operations are part of the step.
You can also access state from outside any workflow, for example to show an agent's chat history in an HTTP handler:

```typescript
app.get('/history/:userID', async (req, res) => {
  const history = (await Agent.ref(req.params.userID).state.get<string[]>('history')) ?? [];
  res.json(history);
});
```

State is scoped to your application: applications that share a system database each see their own state.
State is not tied to any workflow, so deleting an object's workflows doesn't delete its state.

## Processing One Message at a Time

DBOS doesn't lock a durable object, so several workflows can run on the same instance at once, and a write replaces whatever value was stored before it.
If your methods read state, change it, and write it back, like `onMessage` above, two concurrent calls on the same instance could each overwrite the other's changes.

To run one workflow at a time per instance, enqueue its methods on a [partitioned queue](./queue-tutorial.md#partitioning-queues) with a `partitionConcurrency` of 1, using the object ID as the partition key.
Each instance then has its own "mailbox": workflows on one instance run one at a time and in order, while different instances run in parallel.

```typescript
// After DBOS.launch()
await DBOS.registerQueue('agent_mailbox', { partitionConcurrency: 1 });

async function sendMessage(userID: string, text: string): Promise<string> {
  const agent = Agent.ref(userID);
  const handle = await DBOS.startWorkflow(agent, {
    queueName: 'agent_mailbox',
    enqueueOptions: { queuePartitionKey: agent.objectID },
  }).onMessage(text);
  return handle.getResult();
}
```

## Scheduling and Debouncing

To [schedule](./scheduled-workflows.md) a workflow method, pass the method to [`DBOS.createSchedule`](../reference/methods.md#dboscreateschedule) as `workflowFn` and the reference as `object`.
The method must take the usual scheduled workflow arguments, `scheduledAt` and `context`.
To run the scheduled workflows in the instance's mailbox, also pass the queue and the object ID as the partition key:

```typescript
@DBOS.durableObject('Agent')
class Agent extends DurableObject {
  @DBOS.workflow()
  async onTick(scheduledAt: Date, context: unknown): Promise<void> {
    // ...
  }
}

const agent = Agent.ref('user-42');
await DBOS.createSchedule({
  scheduleName: 'agent-user-42-tick',
  workflowFn: Agent.prototype.onTick,
  object: agent,
  schedule: '*/5 * * * *',
  options: { queueName: 'agent_mailbox', queuePartitionKey: agent.objectID },
});
```

To [debounce](./workflow-tutorial.md#debouncing-workflows) a workflow method, create a [`Debouncer`](../reference/methods.md#debouncer) for the method with the reference as its `target`.
Each debouncer debounces the method on one instance:

```typescript
import { Debouncer } from '@dbos-inc/dbos-sdk';

function agentDebouncer(userID: string) {
  return new Debouncer({
    workflow: Agent.prototype.onMessage,
    target: Agent.ref(userID),
    startWorkflowParams: { queueName: 'agent_mailbox', enqueueOptions: { queuePartitionKey: userID } },
  });
}

async function onUserTyping(userID: string, draft: string) {
  await agentDebouncer(userID).debounce('typing', 5000, draft);
}
```

## Finding an Object's Workflows

You can list the workflows that ran on a durable object type or instance by passing `objectName` and `objectID` to [`DBOS.listWorkflows`](../reference/methods.md#dboslistworkflows) or [`DBOS.listQueuedWorkflows`](../reference/methods.md#dboslistqueuedworkflows):

```typescript
const workflows = await DBOS.listWorkflows({ objectName: 'Agent', objectID: 'user-42' });
```

Each workflow's [status](../reference/methods.md#workflow-status) records the `objectName` and `objectID` it ran on.

To call a durable object from outside your application, enqueue its method with a [DBOS Client](../reference/client.md#enqueue), passing the object name and ID:

```typescript
await client.enqueue(
  {
    queueName: 'agent_mailbox',
    workflowName: 'onMessage',
    objectName: 'Agent',
    objectID: 'user-42',
    queuePartitionKey: 'user-42',
  },
  'hello',
);
```

## Deleting an Object

Because instances exist implicitly, there's no call that deletes one.
You can write a method that deletes an instance's state:

```typescript
@DBOS.durableObject('Agent')
class Agent extends DurableObject {
  @DBOS.workflow()
  async delete(): Promise<void> {
    await this.state.clearAll();
  }
}
```
