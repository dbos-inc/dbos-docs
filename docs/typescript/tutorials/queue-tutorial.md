---
sidebar_position: 45
title: Queues & Concurrency
title_meta: TypeScript & Node.js Task Queues on Postgres
description: Run Node.js and TypeScript background jobs on a Postgres-backed queue with DBOS, with concurrency limits, rate limits, priorities, and no Redis.
toc_max_heading_level: 3
---

You can use queues to run many workflows at once with managed concurrency.
Queues provide _flow control_, letting you manage how many workflows run at once or how often workflows are started.

To create a queue, register it with [`DBOS.registerQueue`](../reference/queues.md#dbosregisterqueue):

```javascript
import { DBOS } from "@dbos-inc/dbos-sdk";

await DBOS.registerQueue("example_queue");
```

`DBOS.registerQueue` persists the queue's configuration to the system database, so it must be called **after** [`DBOS.launch()`](../reference/dbos-class.md#dboslaunch).

You can then enqueue any workflow by passing the queue name as an argument to `DBOS.startWorkflow`.
If no queue with that name has been registered, the workflow stays `ENQUEUED` until one is.
Enqueuing a function submits it for execution and returns a [handle](../reference/methods.md#workflow-handles) to it.
Queued tasks are started in first-in, first-out (FIFO) order.

```javascript
class Tasks {
  @DBOS.workflow()
  static async processTask(task) {
    // ...
  }
}

async function main() {
  await DBOS.launch();
  await DBOS.registerQueue("example_queue");

  const task = ...
  const handle = await DBOS.startWorkflow(Tasks, { queueName: "example_queue" }).processTask(task)
}
```

### Queue Example

Here's an example of a workflow using a queue to process tasks in parallel:

```javascript
import { DBOS } from "@dbos-inc/dbos-sdk";

async function taskFunction(task) {
    // ...
}
const taskWorkflow = DBOS.registerWorkflow(taskFunction, {"name": "taskWorkflow"});

async function queueFunction(tasks) {
  const handles = []

  // Enqueue each task so all tasks are processed concurrently.
  for (const task of tasks) {
    handles.push(await DBOS.startWorkflow(taskWorkflow, { queueName: "example_queue" })(task))
  }

  // Wait for each task to complete and retrieve its result.
  // Return the results of all tasks.
  const results = []
  for (const h of handles) {
    results.push(await h.getResult())
  }
  return results
}
const queueWorkflow = DBOS.registerWorkflow(queueFunction, {"name": "queueWorkflow"})

async function main() {
  await DBOS.launch();
  await DBOS.registerQueue("example_queue");
  // ...
}
```

Sometimes, you may wish to receive the result of each task as soon as it's ready instead of waiting for all tasks to complete.
You can do this using [`DBOS.waitFirst`](../reference/methods.md#dboswaitfirst), which waits for any one of a list of workflow handles to complete and returns the first completed handle.

```javascript
async function processTaskFunction(task: Task): Promise<string> {
    const result = ... // process the task
    return result;
}
const processTask = DBOS.registerWorkflow(processTaskFunction, { name: "processTask" });

async function processTasksFunction(tasks: Task[]) {
    const handles: WorkflowHandle<string>[] = [];
    for (const task of tasks) {
        const handle = await DBOS.startWorkflow(processTask, { queueName: "example_queue" })(task);
        handles.push(handle);
    }
    const results: string[] = [];
    let remaining = [...handles];
    while (remaining.length > 0) {
        // Wait for any task to complete
        const completed = await DBOS.waitFirst(remaining);
        const result = await completed.getResult() as string;
        console.log(`Task completed. Result: ${result}`);
        results.push(result);
        // Remove the completed handle
        remaining = remaining.filter(h => h.workflowID !== completed.workflowID);
    }
    return results;
}
const processTasks = DBOS.registerWorkflow(processTasksFunction, { name: "processTasks" });
```

### Enqueueing from Another Application

Often, you want to enqueue a workflow from outside your DBOS application.
For example, let's say you have an API server and a data processing service.
You're using DBOS to build a durable data pipeline in the data processing service.
When the API server receives a request, it should enqueue the data pipeline for execution on the data processing service.

You can use the [DBOS Client](../reference/client.md) to enqueue workflows from outside your DBOS application by connecting directly to your DBOS application's system database.
Since the DBOS Client is designed to be used from outside your DBOS application, workflow and queue metadata must be specified explicitly.

For example, this code registers `pipelineQueue` and enqueues the `dataPipeline` workflow on it with `task` as an argument:

```ts
import { DBOSClient } from "@dbos-inc/dbos-sdk";

const client = await DBOSClient.create({
    systemDatabaseUrl: process.env.DBOS_SYSTEM_DATABASE_URL!,
    // The name of the application that runs the data pipeline
    applicationName: "data-processing-service",
});

await client.registerQueue("pipelineQueue");

type ProcessTask = typeof Tasks.processTask;
await client.enqueue<ProcessTask>(
    {
        workflowName: 'dataPipeline',
        queueName: 'pipelineQueue',
    },
    task);
```

The [queue worker](../examples/queue-worker.md) example shows this design pattern in more detail.

### Enqueueing from PL/pgSQL

You can also enqueue a workflow from a Postgres trigger or stored procedure.
The DBOS System Database includes an [`enqueue_workflow`](../../explanations/system-tables.md#dbosenqueue_workflow) method for this scenario.

For example, here is the previous example of enqueueing the `dataPipeline` workflow on the `pipelineQueue` queue with arguments, but using PL/pgSQL.

```sql
DECLARE workflow_id text;
workflow_id := dbos.enqueue_workflow(
    workflow_name => 'dataPipeline',
    queue_name => 'pipelineQueue',
    positional_args => ARRAY[
        '"task-123"'::json,
        '"data"'::json
    ]
);
```


### Managing Concurrency

You can control how many workflows from a queue run simultaneously by configuring concurrency limits.
This helps prevent resource exhaustion when workflows consume significant memory or processing power.

#### Worker Concurrency

Worker concurrency sets the maximum number of workflows from a queue that can run concurrently on a single DBOS process.
This is particularly useful for resource-intensive workflows to avoid exhausting the resources of any process.
For example, this queue has a worker concurrency of 5, so each process will run at most 5 workflows from this queue simultaneously:

```javascript
import { DBOS } from "@dbos-inc/dbos-sdk";

await DBOS.registerQueue("example_queue", { workerConcurrency: 5 });
```

#### Global Concurrency

Global concurrency limits the total number of workflows from a queue that can run concurrently across all DBOS processes in your application.
For example, this queue will have a maximum of 10 workflows running simultaneously across your entire application.

:::warning
Worker concurrency limits are recommended for most use cases.
Take care when using a global concurrency limit as any `PENDING` workflow on the queue counts toward the limit, including workflows from previous application versions
:::

```javascript
import { DBOS } from "@dbos-inc/dbos-sdk";

await DBOS.registerQueue("example_queue", { globalConcurrency: 10 });
```

#### In-Order Processing

You can use a queue with `globalConcurrency: 1` to guarantee sequential, in-order processing of events.
Only a single event will be processed at a time.
For example, this app processes events sequentially in the order of their arrival:

```javascript
import { DBOS } from "@dbos-inc/dbos-sdk";
import express from "express";

const app = express();

class Tasks {
  @DBOS.workflow()
  static async processTask(task){
    // ... process task
  }
}

app.get("/events/:event", async (req, res) => {
  await DBOS.startWorkflow(Tasks, { queueName: "in_order_queue" }).processTask(req.params);
  await res.send("Workflow Started!");
});

// Launch DBOS, register the queue, and start the server
async function main() {
  DBOS.setConfig({
    name: "my-app",
    systemDatabaseUrl: process.env.DBOS_SYSTEM_DATABASE_URL,
  });
  await DBOS.launch();
  await DBOS.registerQueue("in_order_queue", { globalConcurrency: 1 });
  app.listen(3000, () => {});
}

main().catch(console.log);
```


### Rate Limiting

You can set _rate limits_ for a queue, limiting the number of functions that it can start in a given period.
Rate limits are global across all DBOS processes using this queue.
For example, this queue has a limit of 50 with a period of 30 seconds, so it may not start more than 50 functions in 30 seconds:

```javascript
await DBOS.registerQueue("example_queue", { rateLimit: { limitPerPeriod: 50, periodSec: 30 } });
```

Rate limits are especially useful when working with a rate-limited API, such as many LLM APIs.

### Reconfiguring Queues at Runtime

Because queue configuration lives in the system database, you can change a queue's configuration at runtime without redeploying or restarting your workers.
Use [`DBOS.retrieveQueue`](../reference/queues.md#dbosretrievequeue) to fetch a queue, then call its [`set`](../reference/queues.md#reconfiguring-queues) methods.
Workers pick up the new configuration on their next polling iteration.

```javascript
const queue = await DBOS.retrieveQueue("example_queue");
if (queue !== null) {
  // Change the queue's global concurrency.
  await queue.setGlobalConcurrency(20);

  // Change its rate limit.
  await queue.setRateLimit({ limitPerPeriod: 25, periodSec: 30 });
}
```

You can also do this from a [`DBOSClient`](../reference/client.md), which is useful for managing queues from an admin tool or another service.

:::warning
If your application calls [`DBOS.registerQueue`](../reference/queues.md#dbosregisterqueue) on startup, the next process to start can overwrite settings you applied at runtime via `set` methods.
Either update the `registerQueue` call to match the new configuration, or pass `onConflict: "never_update"` to preserve the runtime changes.

During a rolling deployment, a new application version becomes the latest when its first process calls `DBOS.launch()`.
From then on, older versions that call `DBOS.registerQueue` with the [default conflict policy](../reference/queues.md#dbosregisterqueue) leave existing queues unchanged.
:::

### Setting Timeouts

You can set a timeout for an enqueued workflow by passing a `timeoutMS` argument to `DBOS.startWorkflow`.
When the timeout expires, the workflow **and all its children** are cancelled.
Cancelling a workflow sets its status to `CANCELLED` and preempts its execution at the beginning of its next step.

Timeouts are **start-to-completion**: a workflow's timeout does not begin until the workflow is dequeued and starts execution.
Also, timeouts are **durable**: they are stored in the database and persist across restarts, so workflows can have very long timeouts.

Example syntax:

```javascript
async function taskFunction(task) {
    // ...
}
const taskWorkflow = DBOS.registerWorkflow(taskFunction, {"name": "taskWorkflow"});

async function main() {
  await DBOS.launch();
  await DBOS.registerQueue("example_queue");

  const task = ...
  const timeout = ... // Timeout in milliseconds
  const handle = await DBOS.startWorkflow(taskWorkflow, { queueName: "example_queue", timeoutMS: timeout })(task);
}
```

### Partitioning Queues

You can **partition** queues to distribute work across dynamically created queue partitions.
A queue is partitioned if you register it with any per-partition flow control limit:

| Option | Meaning |
| --- | --- |
| `partitionConcurrency` | Maximum workflows from any one partition running at once across all processes. |
| `partitionWorkerConcurrency` | Maximum workflows from any one partition running at once on a single process. |
| `partitionRateLimit` | Maximum workflows that may be started from any one partition in a given period. |

When you enqueue a workflow on a partitioned queue, you must supply a queue partition key.
Essentially, you can think of each partition as a "subqueue" you dynamically create by enqueueing a workflow with a partition key.

For example, suppose you want your users to each be able to run at most one task at a time.
You can do this with a queue whose `partitionConcurrency` is 1, where the partition key is user ID.

**Example Syntax**

```ts
await DBOS.registerQueue("example_queue", { partitionConcurrency: 1 });

async function onUserTaskSubmission(userID: string, task: Task) {
    // Partition the task queue by user ID. As the queue has a
    // per-partition concurrency of 1, this means that at most one
    // task can run at once per user (but tasks from different
    // users can run concurrently).
    await DBOS.startWorkflow(taskWorkflow, { queueName: "example_queue", enqueueOptions: { queuePartitionKey: userID } })(task);
}
```

:::warning
Every enqueue on a partitioned queue must supply a partition key.
A workflow enqueued on a partitioned queue without a partition key stays `ENQUEUED` and is not dequeued.
:::

#### Combining Queue-Wide and Per-Partition Limits

A partitioned queue enforces its per-partition limits **and** its queue-wide limits ([`globalConcurrency`](#global-concurrency), [`workerConcurrency`](#worker-concurrency), and [`rateLimit`](#rate-limiting)) at the same time.
This lets you protect your workers from overload while still fairly distributing work between partitions.

For example, this "fair queue" runs at most one task per user, but no more than 10 tasks on any single process:

```ts
await DBOS.registerQueue("fair_queue", { partitionConcurrency: 1, workerConcurrency: 10 });
```

Each queue-wide limit has a per-partition counterpart, so you can mix and match them freely:

```ts
// At most 100 tasks running globally and 25 running per tenant,
// at most 10 tasks running per process and 2 per tenant per process,
// and at most 1000 tasks started per minute globally and 50 per tenant.
await DBOS.registerQueue("tenant_queue", {
    globalConcurrency: 100,
    workerConcurrency: 10,
    rateLimit: { limitPerPeriod: 1000, periodSec: 60 },
    partitionConcurrency: 25,
    partitionWorkerConcurrency: 2,
    partitionRateLimit: { limitPerPeriod: 50, periodSec: 60 },
});
```

Each per-partition concurrency limit must be less than or equal to its queue-wide counterpart, and `partitionWorkerConcurrency` must be less than or equal to `partitionConcurrency`.

### Deduplication

You can set a deduplication ID for an enqueued workflow as an argument to `DBOS.startWorkflow`.
At any given time, only one workflow with a specific deduplication ID can be enqueued in the specified queue.
If a workflow with a deduplication ID is currently enqueued, delayed, suspended, or actively executing (status `ENQUEUED`, `DELAYED`, `SUSPENDED`, or `PENDING`), subsequent workflow enqueue attempt with the same deduplication ID in the same queue will raise a `DBOSQueueDuplicatedError` exception.

For example, this is useful if you only want to have one workflow active at a time per user&mdash;set the deduplication ID to the user's ID.

Example syntax:

```javascript
async function taskFunction(task) {
    // ...
}
const taskWorkflow = DBOS.registerWorkflow(taskFunction, {"name": "taskWorkflow"});

async function main() {
  await DBOS.launch();
  await DBOS.registerQueue("example_queue");

  const task = ...
  const dedup: string = ...
  try {
    const handle = await DBOS.startWorkflow(taskWorkflow, { queueName: "example_queue", enqueueOptions: { deduplicationID: dedup } })(task);
  } catch (e) {
    // Handle DBOSQueueDuplicatedError
  }
}
```

### Singleton Workflows

If you want only one instance of a workflow to be active at a time, you can set `duplicationPolicy: 'return-existing'` on `DBOS.startWorkflow`.
When a workflow with the same `deduplicationID` is already enqueued, delayed, or executing on the queue, this returns a handle to that existing workflow instead of throwing `DBOSQueueDuplicatedError`.
The arguments passed by the colliding caller are discarded, and the returned handle resolves with the original workflow's result.

This requires both a `queueName` and an `enqueueOptions.deduplicationID`.
Once the original workflow completes, it releases its deduplication ID, so the next caller starts a new workflow.

Example syntax:

```javascript
async function taskFunction(task) {
    // ...
}
const taskWorkflow = DBOS.registerWorkflow(taskFunction, { name: "taskWorkflow" });

async function main() {
  await DBOS.launch();
  await DBOS.registerQueue("example_queue");

  // Only one workflow with deduplicationID "singleton" can run on this queue
  // at a time. Subsequent callers attach to it and receive its result.
  const handle = await DBOS.startWorkflow(taskWorkflow, {
    queueName: "example_queue",
    enqueueOptions: { deduplicationID: "singleton" },
    duplicationPolicy: "return-existing",
  })(task);
  const result = await handle.getResult();
}
```

### Priority

You can set a priority for an enqueued workflow as an argument to `DBOS.startWorkflow`.
Workflows with the same priority are dequeued in **FIFO (first in, first out)** order. Priority values can range from `0` to `2,147,483,647`, where **a low number indicates a higher priority**.
Priority is enabled on every queue; no extra configuration is needed.

:::tip
Workflows without assigned priorities have priority `0`, the highest priority.
:::

Example syntax:

```javascript
async function taskFunction(task) {
    // ...
}
const taskWorkflow = DBOS.registerWorkflow(taskFunction, {"name": "taskWorkflow"});

async function main() {
  await DBOS.launch();
  await DBOS.registerQueue("example_queue");

  const task = ...
  const priority: number = ...
  const handle = await DBOS.startWorkflow(taskWorkflow, { queueName: "example_queue", enqueueOptions: { priority: priority } })(task);
}
```

You can also dynamically update the priority of an already-enqueued workflow using [`DBOS.setWorkflowPriority`](../reference/methods.md#dbossetworkflowpriority):

```javascript
await DBOS.setWorkflowPriority(handle.workflowID, 0); // Promote to highest priority
```

This only affects workflows with `ENQUEUED` or `DELAYED` status.

### Delayed Execution

You can delay an enqueued workflow by a specified number of seconds using the `delaySeconds` enqueue option.
The workflow is initially placed in `DELAYED` status and does not execute.
After the delay expires, it transitions to `ENQUEUED` status and may be dequeued and executed.
This is useful for scheduling workflows to run at a future time.

Example syntax:

```javascript
async function sendReminderFunc(userId: string) {
    // ...
}
const sendReminder = DBOS.registerWorkflow(sendReminderFunc, {"name": "sendReminder"});

async function main() {
  await DBOS.launch();
  await DBOS.registerQueue("example_queue");

  // Send a reminder in one hour
  await DBOS.startWorkflow(sendReminder, {
    queueName: "example_queue",
    enqueueOptions: { delaySeconds: 3600 }
  })(userId);
}
```

You can also dynamically update the delay of a `DELAYED` workflow using [`DBOS.setWorkflowDelay`](../reference/methods.md#dbossetworkflowdelay):

```javascript
// Shorten the delay to 10 seconds from now
await DBOS.setWorkflowDelay(handle.workflowID, { delaySeconds: 10 });

// Or set an absolute deadline
await DBOS.setWorkflowDelay(handle.workflowID, { delayUntilEpochMS: Date.now() + 60000 });
```

## Explicit Queue Listening

By default, a process running DBOS listens to (dequeues workflows from) all queues owned by its application in its system database.
However, sometimes you only want a process to listen to a specific list of queues.
You can configure `listenQueues` in your [DBOS configuration](../reference/configuration.md) to explicitly tell a process running DBOS to only listen to a specific set of queues.
Each entry is a queue name; names that don't match any queue at launch are deferred until a queue is registered with that name.

This is particularly useful when managing heterogeneous workers, where specific tasks should execute on specific physical servers.
For example, say you have a mix of CPU workers and GPU workers and you want CPU tasks to only execute on CPU workers and GPU tasks to only execute on GPU workers.
You can create separate queues for CPU and GPU tasks and configure each type of worker to only listen to the appropriate queue:

```javascript
import { DBOS } from "@dbos-inc/dbos-sdk";

async function main() {
  const workerType = process.env.WORKER_TYPE; // "cpu" or "gpu"
  const config = // ...

  if (workerType === "gpu") {
    // GPU workers will only dequeue and execute workflows from the GPU queue
    config.listenQueues = ["gpu_queue"];
  } else if (workerType === "cpu") {
    // CPU workers will only dequeue and execute workflows from the CPU queue
    config.listenQueues = ["cpu_queue"];
  }

  DBOS.setConfig(config);
  await DBOS.launch();
  await DBOS.registerQueue("cpu_queue");
  await DBOS.registerQueue("gpu_queue");
}
```

Note that `listenQueues` only controls what workflows are dequeued, not what workflows can be enqueued, so you can freely enqueue tasks onto the GPU queue from a CPU worker for execution on a GPU worker, and vice versa.
