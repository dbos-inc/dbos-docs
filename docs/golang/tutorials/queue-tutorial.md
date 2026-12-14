---
sidebar_position: 45
title: Queues & Concurrency
toc_max_heading_level: 3
---

You can use queues to run many workflows at once with managed concurrency.
Queues provide _flow control_, letting you manage how many workflows run at once or how often workflows are started.

To create a queue, register it with [`RegisterQueue`](../reference/queues#registerqueue):

```go
queue, err := dbos.RegisterQueue(dbosContext, "example_queue")
```

`RegisterQueue` saves a new queue's configuration in the system database and returns a `Queue` handle.
You can register a queue before or after [`Launch`](../reference/dbos-context.md#launch).
If multiple applications [share a system database](../../explanations/sharing-a-system-database.md), each queue is owned by the application that registers it, and only that application dequeues workflows from it.

When you deploy a new version, the previous version remains the latest until the first process of the new version calls `Launch`.
If that process calls `RegisterQueue` before `Launch`, the [default conflict policy](../reference/queues.md#withqueueonconflict) leaves an existing queue unchanged.
The returned handle reflects the settings stored in the database.
See [Reconfiguring Queues](#reconfiguring-queues) to apply changes on the first process.

To enqueue a workflow, pass the handle to [`WithQueue`](../reference/workflows-steps#withqueue) when calling `RunWorkflow`.
You can also fetch a queue handle with [`RetrieveQueue`](../reference/queues.md#retrievequeue).

Enqueuing a function submits it for execution and returns a [handle](../reference/workflows-steps#workflowhandle) to it.
Queued tasks are started in first-in, first-out (FIFO) order.

```go
func processTask(ctx dbos.Context, task string) (string, error) {
    // Process the task...
    return fmt.Sprintf("Processed: %s", task), nil
}

func example(dbosContext dbos.Context, queue dbos.Queue) error {
    // Enqueue a workflow
    task := "example_task"
    handle, err := dbos.RunWorkflow(dbosContext, processTask, task, dbos.WithQueue(queue))
    if err != nil {
        return err
    }
    
    // Get the result
    result, err := handle.GetResult()
    if err != nil {
        return err
    }
    fmt.Println("Task result:", result)
    return nil
}
```

### Queue Example

Here's an example of a workflow using a queue to process tasks concurrently:

```go
func taskWorkflow(ctx dbos.Context, task string) (string, error) {
    // Process the task...
    return fmt.Sprintf("Processed: %s", task), nil
}

func queueWorkflow(ctx dbos.Context, queueName string) ([]string, error) {
    // Look up the queue handle by name
    queue, err := dbos.RetrieveQueue(ctx, queueName)
    if err != nil {
        return nil, err
    }

    // Enqueue each task so all tasks are processed concurrently
    tasks := []string{"task1", "task2", "task3", "task4", "task5"}

    var handles []dbos.WorkflowHandle[string]
    for _, task := range tasks {
        handle, err := dbos.RunWorkflow(ctx, taskWorkflow, task, dbos.WithQueue(queue))
        if err != nil {
            return nil, fmt.Errorf("failed to enqueue task %s: %w", task, err)
        }
        handles = append(handles, handle)
    }

    // Wait for each task to complete and retrieve its result
    var results []string
    for i, handle := range handles {
        result, err := handle.GetResult()
        if err != nil {
            return nil, fmt.Errorf("task %d failed: %w", i, err)
        }
        results = append(results, result)
    }

    return results, nil
}

func example(dbosContext dbos.Context) error {
    handle, err := dbos.RunWorkflow(dbosContext, queueWorkflow, "example_queue")
    if err != nil {
        return err
    }

    results, err := handle.GetResult()
    if err != nil {
        return err
    }

    for _, result := range results {
        fmt.Println(result)
    }
    return nil
}
```

Sometimes, you may wish to receive the result of each task as soon as it's ready instead of waiting for all tasks to complete.
You can do this using [`Send` and `Recv`](./workflow-communication.md#workflow-messaging-and-notifications).
Each enqueued workflow sends a message to the main workflow when it's done processing its task.
The main workflow awaits those messages, retrieving the result of each task as soon as the task completes.

```go
const TaskCompleteTopic = "task_complete"

// The queue handle returned by RegisterQueue, e.g. stored in a package-level variable
var queue dbos.Queue

type TaskInput struct {
    ParentWorkflowID string
    TaskID           int
    Task             string
}

func processTask(ctx dbos.Context, input TaskInput) (string, error) {
    result := ... // Process the task

    // Notify the main workflow this task is complete
    err := dbos.Send(ctx, input.ParentWorkflowID, input.TaskID, TaskCompleteTopic)
    if err != nil {
        return "", fmt.Errorf("failed to send completion notification: %w", err)
    }
    return result, nil
}

func processTasks(ctx dbos.Context, tasks []string) ([]string, error) {
    parentWorkflowID, err := dbos.GetWorkflowID(ctx)
    if err != nil {
        return nil, fmt.Errorf("failed to get workflow ID: %w", err)
    }

    var handles []dbos.WorkflowHandle[string]
    for i, task := range tasks {
        handle, err := dbos.RunWorkflow(ctx, processTask,
            TaskInput{ParentWorkflowID: parentWorkflowID, TaskID: i, Task: task},
            dbos.WithQueue(queue),
        )
        if err != nil {
            return nil, fmt.Errorf("failed to enqueue task %d: %w", i, err)
        }
        handles = append(handles, handle)
    }

    var results []string
    for len(results) < len(tasks) {
        // Wait for a notification that a task is complete
        completedTaskID, err := dbos.Recv[int](ctx, TaskCompleteTopic, 5*time.Minute)
        if err != nil {
            return nil, fmt.Errorf("timeout waiting for task completion: %w", err)
        }
        // Retrieve result of the completed task
        completedTaskHandle := handles[completedTaskID]
        result, err := completedTaskHandle.GetResult()
        if err != nil {
            return nil, fmt.Errorf("task %d failed: %w", completedTaskID, err)
        }
        fmt.Printf("Task %d completed. Result: %s\n", completedTaskID, result)
        results = append(results, result)
    }
    return results, nil
}
```

### Enqueueing from Another Application

Often, you want to enqueue a workflow from outside your DBOS application.
For example, let's say you have an API server and a data processing service.
You're using DBOS to build a durable data pipeline in the data processing service.
When the API server receives a request, it should enqueue the data pipeline for execution on the data processing service.

You can use the [DBOS Client](../reference/dbos-context.md#newclient) to enqueue workflows from outside your DBOS application by connecting directly to your DBOS application's system database.
Since the DBOS Client is designed to be used from outside your DBOS application, workflow and queue metadata must be specified explicitly.

For example, this code enqueues the `dataPipeline` workflow on the `pipelineQueue` queue with a `ProcessInput` argument:

```go
type ProcessInput struct {
    TaskID string
    Data   string
}

type ProcessOutput struct {
    Result string
    Status string
}

config := dbos.ClientConfig{
    DatabaseURL: os.Getenv("DBOS_SYSTEM_DATABASE_URL"),
    // The name of the application that runs the data pipeline
    AppName:     "data-processing-service",
}
client, err := dbos.NewClient(context.Background(), config)
if err != nil {
    log.Fatal(err)
}
defer dbos.Shutdown(client, 5*time.Second)

handle, err := dbos.Enqueue[ProcessOutput](
    client, 
    "pipelineQueue",
    "dataPipeline",
    ProcessInput{TaskID: "task-123", Data: "data"},
)
if err != nil {
    log.Fatal(err)
}
```

If your application tables live in the same database as the DBOS system schema, you can enqueue a workflow **atomically** with your own writes by passing your open transaction with [`WithEnqueueTransaction`](../reference/methods.md#withenqueuetransaction).
The workflow is enqueued only when you commit; if you roll back, it never existed:

```go
tx, err := pool.Begin(ctx)
if err != nil {
    log.Fatal(err)
}
defer tx.Rollback(ctx)

_, err = tx.Exec(ctx, "INSERT INTO tasks (id, data) VALUES ($1, $2)", "task-123", "data")
if err != nil {
    log.Fatal(err)
}
handle, err := dbos.Enqueue[ProcessOutput](
    client,
    "pipelineQueue",
    "dataPipeline",
    ProcessInput{TaskID: "task-123", Data: "data"},
    dbos.WithEnqueueTransaction(tx),
)
if err != nil {
    log.Fatal(err)
}
if err := tx.Commit(ctx); err != nil {
    log.Fatal(err)
}
```

[`Send`](../reference/methods.md#send) accepts a transaction the same way, with [`WithSendTransaction`](../reference/methods.md#withsendtransaction).

### Managing Concurrency

You can control how many workflows from a queue run simultaneously by configuring concurrency limits.
This helps prevent resource exhaustion when workflows consume significant memory or processing power.

#### Worker Concurrency

Worker concurrency sets the maximum number of workflows from a queue that can run concurrently on a single DBOS process.
This is particularly useful for resource-intensive workflows to avoid exhausting the resources of any process.
For example, this queue has a worker concurrency of 5, so each process will run at most 5 workflows from this queue simultaneously:

```go
queue, err := dbos.RegisterQueue(dbosContext, "example_queue", dbos.WithWorkerConcurrency(5))
```

#### Global Concurrency

Global concurrency limits the total number of workflows from a queue that can run concurrently across all DBOS processes in your application.
For example, this queue will have a maximum of 10 workflows running simultaneously across your entire application.

:::warning
Worker concurrency limits are recommended for most use cases.
Take care when using a global concurrency limit as any `PENDING` workflow on the queue counts toward the limit, including workflows from previous application versions
:::

```go
queue, err := dbos.RegisterQueue(dbosContext, "example_queue", dbos.WithGlobalConcurrency(10))
```

### Rate Limiting

You can set _rate limits_ for a queue, limiting the number of functions that it can start in a given period.
Rate limits are global across all DBOS processes using this queue.
For example, this queue has a limit of 100 workflows with a period of 60 seconds, so it may not start more than 100 workflows in 60 seconds:

```go
queue, err := dbos.RegisterQueue(dbosContext, "example_queue",
    dbos.WithRateLimiter(&dbos.RateLimiter{
        Limit:  100,
        Period: 60 * time.Second,
    }))
```

Rate limits are especially useful when working with a rate-limited API, such as many LLM APIs.

### Reconfiguring Queues

To apply new settings on the first process of a new version, call `RegisterQueue` **after** `Launch`.
If you need to register before `Launch`, pass `dbos.WithQueueOnConflict(dbos.QueueConflictAlwaysUpdate)`.
Use this option with care during rolling deployments because it also lets older versions overwrite newer settings.

You can also change individual settings at runtime without restarting your workers.
Use [`RetrieveQueue`](../reference/queues.md#retrievequeue) to fetch a queue, then call its [`Set*`](../reference/queues.md#reconfiguring-queues) methods.

```go
queue, err := dbos.RetrieveQueue(dbosContext, "example_queue")
if err != nil {
    return err
}
concurrency := 50
err = queue.SetGlobalConcurrency(dbosContext, &concurrency)
```

Workers pick up changes when they poll the database, but changes made by another process don't refresh your queue handle.
For example, if another process enables partitioning, `RunWorkflow` still checks partition keys against the old handle.
Call `RetrieveQueue` again and use the new handle when enqueuing.

:::warning
If your application calls `RegisterQueue` on startup, a later process can overwrite runtime changes.
To preserve them, keep the registration options in sync with those changes or pass `dbos.WithQueueOnConflict(dbos.QueueConflictNeverUpdate)`.
:::

### Deduplication

You can set a deduplication ID for an enqueued workflow using [`WithDeduplicationID`](../reference/workflows-steps#withdeduplicationid) when calling `RunWorkflow`.
At any given time, only one workflow with a specific deduplication ID can be enqueued in the specified queue.
If a workflow with a deduplication ID is currently enqueued or actively executing (status `ENQUEUED` or `PENDING`), subsequent workflow enqueue attempts with the same deduplication ID in the same queue will return an error.
Alternatively, use [`WithDeduplicationPolicy(dbos.DeduplicationPolicyReturnExisting)`](../reference/workflows-steps#withdeduplicationpolicy) to instead return a handle to the existing workflow holding the deduplication ID.

For example, this is useful if you only want to have one workflow active at a time per user&mdash;set the deduplication ID to the user's ID.

**Example syntax:**

```go
func taskWorkflow(ctx dbos.Context, task string) (string, error) {
    // Process the task...
    return "completed", nil
}

func example(dbosContext dbos.Context, queue dbos.Queue) error {
    task := "example_task"
    deduplicationID := "user_12345" // Use user ID for deduplication
    
    handle, err := dbos.RunWorkflow(
        dbosContext, taskWorkflow, task,
        dbos.WithQueue(queue),
        dbos.WithDeduplicationID(deduplicationID))
    if err != nil {
        // Handle deduplication error or other failures
        return fmt.Errorf("failed to enqueue workflow: %w", err)
    }
    
    result, err := handle.GetResult()
    if err != nil {
        return fmt.Errorf("workflow failed: %w", err)
    }
    
    fmt.Printf("Workflow completed: %s\n", result)
    return nil
}
```

### Priority

You can set a priority for an enqueued workflow using [`WithPriority`](../reference/workflows-steps#withpriority) when calling `RunWorkflow`.
Workflows with the same priority are dequeued in **FIFO (first in, first out)** order. Priority values can range from `1` to `2,147,483,647`, where **a low number indicates a higher priority**.

:::tip
Workflows without assigned priorities have the highest priority and are dequeued before workflows with assigned priorities.
:::

**Example syntax:**

```go
func taskWorkflow(ctx dbos.Context, task string) (string, error) {
    // Process the task...
    return "completed", nil
}

func example(dbosContext dbos.Context, queue dbos.Queue) error {
    task := "example_task"
    priority := uint(10) // Lower number = higher priority
    
    handle, err := dbos.RunWorkflow(dbosContext, taskWorkflow, task,
        dbos.WithQueue(queue),
        dbos.WithPriority(priority))
    if err != nil {
        return err
    }
    
    result, err := handle.GetResult()
    if err != nil {
        return fmt.Errorf("workflow failed: %w", err)
    }
    
    fmt.Printf("Workflow completed: %s\n", result)
    return nil
}
```

### Partitioning Queues

You can **partition** queues to distribute work across dynamically created queue partitions.
A queue is partitioned if you register it with any per-partition flow control limit:

| Option | Meaning |
| --- | --- |
| [`WithPartitionConcurrency`](../reference/queues.md#withpartitionconcurrency) | Maximum workflows from any one partition running at once across all processes. |
| [`WithPartitionWorkerConcurrency`](../reference/queues.md#withpartitionworkerconcurrency) | Maximum workflows from any one partition running at once on a single process. |
| [`WithPartitionRateLimiter`](../reference/queues.md#withpartitionratelimiter) | Maximum workflows that may be started from any one partition in a given period. |

When you enqueue a workflow on a partitioned queue, you must supply a queue partition key.
Essentially, you can think of each partition as a "subqueue" you dynamically create by enqueueing a workflow with a partition key.

For example, suppose you want your users to each be able to run at most one task at a time.
You can do this with a queue whose partition concurrency is 1, where the partition key is user ID.

**Example Syntax:**

```go
// Create a partitioned queue with a per-partition concurrency limit of 1
partitionedQueue, err := dbos.RegisterQueue(dbosContext, "user-tasks",
    dbos.WithPartitionConcurrency(1),
)

type Task struct {
    TaskID string
    Data   string
}

func processTask(ctx dbos.Context, task Task) (string, error) {
    // Process the task...
    return fmt.Sprintf("Processed task %s", task.TaskID), nil
}

func onUserTaskSubmission(dbosContext dbos.Context, userID string, task Task) error {
    // Partition the task queue by user ID. As the queue has a
    // per-partition concurrency of 1, this means that at most one
    // task can run at once per user (but tasks from different
    // users can run concurrently).
    handle, err := dbos.RunWorkflow(dbosContext, processTask, task,
        dbos.WithQueue(partitionedQueue),
        dbos.WithQueuePartitionKey(userID),
    )
    if err != nil {
        return fmt.Errorf("failed to enqueue task: %w", err)
    }

    result, err := handle.GetResult()
    if err != nil {
        return fmt.Errorf("task failed: %w", err)
    }

    fmt.Printf("Task completed: %s\n", result)
    return nil
}
```

:::info
- Partition keys are required when enqueueing to a partitioned queue.
- Partition keys cannot be used with non-partitioned queues.
- Partition keys and deduplication IDs cannot be used together.
:::

:::warning
Every enqueue on a partitioned queue must supply a partition key.
A workflow enqueued on a partitioned queue without a partition key stays `ENQUEUED` and is not dequeued.
This also applies to workflows that were enqueued before a queue was partitioned at runtime through its [`Set*`](../reference/queues.md#reconfiguring-queues) methods.
:::

#### Combining Queue-Wide and Per-Partition Limits

A partitioned queue enforces its per-partition limits **and** its queue-wide limits ([`WithGlobalConcurrency`](#global-concurrency), [`WithWorkerConcurrency`](#worker-concurrency), and [`WithRateLimiter`](#rate-limiting)) at the same time.
This lets you protect your workers from overload while still fairly distributing work between partitions.

For example, this "fair queue" runs at most one task per user, but no more than 10 tasks on any single process:

```go
fairQueue, err := dbos.RegisterQueue(dbosContext, "fair-queue",
    dbos.WithPartitionConcurrency(1),
    dbos.WithWorkerConcurrency(10),
)
```

Each queue-wide limit has a per-partition counterpart, so you can mix and match them freely:

```go
// At most 100 tasks running globally and 25 running per tenant,
// at most 10 tasks running per process and 2 per tenant per process,
// and at most 1000 tasks started per minute globally and 50 per tenant.
tenantQueue, err := dbos.RegisterQueue(dbosContext, "tenant-queue",
    dbos.WithGlobalConcurrency(100),
    dbos.WithWorkerConcurrency(10),
    dbos.WithRateLimiter(&dbos.RateLimiter{Limit: 1000, Period: 60 * time.Second}),
    dbos.WithPartitionConcurrency(25),
    dbos.WithPartitionWorkerConcurrency(2),
    dbos.WithPartitionRateLimiter(&dbos.RateLimiter{Limit: 50, Period: 60 * time.Second}),
)
```

Each per-partition concurrency limit must be less than or equal to its queue-wide counterpart, and the partition worker concurrency must be less than or equal to the partition concurrency.

:::note
Queues registered with the deprecated [`WithPartitionQueue`](../reference/queues.md#withpartitionqueue) option instead apply their queue-wide limits to each partition, and cannot combine the two.
:::

### Delayed Execution

You can delay an enqueued workflow's execution using [`WithDelay`](../reference/workflows-steps#withdelay).
The workflow is initially placed in `DELAYED` status and does not execute.
After the delay expires, it transitions to `ENQUEUED` status and may be dequeued and executed.
This is useful for scheduling workflows to run at a future time.

**Example syntax:**

```go
remindersQueue, err := dbos.RegisterQueue(dbosContext, "reminders")
if err != nil {
    return err
}

// Send a reminder in one hour
handle, err := dbos.RunWorkflow(dbosContext, sendReminder, userID,
    dbos.WithQueue(remindersQueue),
    dbos.WithDelay(1 * time.Hour),
)
```

When [enqueueing from a Client](#enqueueing-from-another-application), use [`WithEnqueueDelay`](../reference/methods.md#enqueue) instead.

You can also dynamically update or shorten the delay of a `DELAYED` workflow using [`SetWorkflowDelay`](../reference/methods.md#setworkflowdelay):

```go
// Shorten the delay to 10 seconds from now
err := dbos.SetWorkflowDelay(ctx, handle.GetWorkflowID(), dbos.WithDelayDuration(10*time.Second))

// Or set an absolute deadline
err = dbos.SetWorkflowDelay(ctx, handle.GetWorkflowID(), dbos.WithDelayUntil(time.Now().Add(time.Minute)))
```

### Listening to Specific Queues

By default, every DBOS process listens to all registered queues.
You can use [`ListenQueues`](../reference/queues.md#listenqueues) to configure a process to listen to only a subset of queues.
This is useful when you have multiple DBOS processes and want each one to handle different types of work.

```go
dbos.RegisterQueue(dbosContext, "email-queue")
dbos.RegisterQueue(dbosContext, "data-queue")

// This process will only dequeue workflows from the email queue
dbos.ListenQueues(dbosContext, "email-queue")

dbos.Launch(dbosContext)
```

Note that `ListenQueues` only controls what workflows are dequeued, not what workflows can be enqueued, so any process can still enqueue workflows on any queue.
Queue names may be added to the listen set at any time, including after `Launch()`.
