---
sidebar_position: 30
title: DBOS Methods & Variables
title_meta: DBOS Java Methods API Reference
description: API reference for the DBOS Java methods that enqueue and manage workflows, send messages, publish events, stream data, and sleep durably.
toc_max_heading_level: 3
---

## Workflow Communication Methods

### getEvent

```java
<T> Optional<T> getEvent(String workflowId, String key, Duration timeout)
```

Retrieve the latest value of an event published by the workflow identified by `workflowId` to the key `key`.
If the event does not yet exist, wait for it to be published, returning empty if the wait times out. If the calling workflow is cancelled while waiting, throws `DBOSWorkflowCancelledException`.

**Parameters:**
- **workflowId**: The identifier of the workflow whose events to retrieve.
- **key**: The key of the event to retrieve.
- **timeout**: A timeout duration. If the wait times out, an empty Optional is returned.

### setEvent

```java
void setEvent(String key, Object value)
void setEvent(String key, Object value, SerializationStrategy serialization)
```

Create and associate with this workflow an event with key `key` and value `value`.
If the event already exists, update its value.
`setEvent` can only be called from within a workflow.

**Parameters:**
- **key**: The key of the event.
- **value**: The value of the event. Must be serializable.
- **serialization**: The [serialization strategy](#serialization-strategy) to use for this event. Defaults to `SerializationStrategy.DEFAULT`, which uses the serialization format recorded for the calling workflow.

### getAllEvents

```java
Map<String, Object> getAllEvents(String workflowId)
```

Retrieve all events published by the workflow identified by `workflowId`, returned as a map of event key to deserialized value.

**Parameters:**
- **workflowId**: The identifier of the workflow whose events to retrieve.

### send

```java
void send(String destinationId, Object message, String topic)
void send(String destinationId, Object message, String topic, String idempotencyKey)
void send(String destinationId, Object message, String topic, String idempotencyKey, SerializationStrategy serialization)
```

Send a message to the workflow identified by `destinationID`.
Messages can optionally be associated with a topic.

**Parameters:**
- **destinationId**: The workflow to which to send the message.
- **message**: The message to send. Must be serializable.
- **topic**: A topic with which to associate the message. Messages are enqueued per-topic on the receiver.
- **idempotencyKey**: If `dbos.send` is called from outside a workflow and an idempotency key is set, the message will only be sent once no matter how many times `dbos.send` is called with this key.
- **serialization**: The [serialization strategy](#serialization-strategy) to use for this message. Defaults to `SerializationStrategy.DEFAULT`, which inside a workflow uses the serialization format recorded for the sending workflow (for example, a workflow started with portable serialization sends portable messages), and outside a workflow uses the application's configured serializer.

### sendBulk

```java
void sendBulk(List<SendMessage> messages)
void sendBulk(List<SendMessage> messages, boolean sendToForks)
void sendBulk(List<SendMessage> messages, boolean sendToForks, SerializationStrategy serialization)
```

Send multiple messages to workflows in a single batch. Each message is delivered to its destination workflow independently; messages need not share the same destination.

**Parameters:**
- **messages**: A list of [`SendMessage`](#sendmessage) records describing each message to send.
- **sendToForks**: If `true`, also deliver each message to any forked copies of the destination workflow. Defaults to `false`.
- **serialization**: The [serialization strategy](#serialization-strategy) to use for all messages in the batch. Defaults to `SerializationStrategy.DEFAULT`, which behaves as described for [`send`](#send).

#### SendMessage

```java
new SendMessage(String destinationId, Object message)
new SendMessage(String destinationId, Object message, String topic)
new SendMessage(String destinationId, Object message, String topic, String idempotencyKey)
```

A record describing a single message in a [`sendBulk`](#sendbulk) batch.

**Parameters:**
- **destinationId**: The workflow to which to send the message.
- **message**: The message to send. Must be serializable.
- **topic**: A topic with which to associate the message.
- **idempotencyKey**: Idempotency key for exactly-once delivery; a message with a given key is sent only once.

### recv

```java
<T> Optional<T> recv(String topic, Duration timeout)
<T> Optional<T> recv(String topic, Duration timeout, boolean suspend)
```

Receive and return a message sent to this workflow.
Can only be called from within a workflow.
Messages are dequeued first-in, first-out from a queue associated with the topic.
Calls to `recv` wait for the next message in the queue, returning an empty `Optional` if the wait times out. If the workflow is cancelled while waiting, `recv` throws `DBOSWorkflowCancelledException`.

**Parameters:**
- **topic**: A topic queue on which to wait.
- **timeout**: A timeout duration. If the wait times out, return an empty Optional.
- **suspend**: If `true` and no message is waiting, [suspend the workflow](../tutorials/workflow-tutorial.md#suspending-workflows) until a message arrives on its topic or the timeout passes, instead of keeping it in memory. Requires [`withSuspendMode`](./lifecycle.md#dbosconfig) and the DBOS Enterprise Extensions; otherwise throws `IllegalStateException`. Defaults to `false`.

### sleep

```java
void sleep(Duration duration)
void sleep(Duration duration, boolean suspend)
```

Sleep for the given duration.
If called from within a workflow, this sleep is durable&mdash;it records its intended wake-up time in the database so if it is interrupted and recovers, it still wakes up at the intended time.
The wake-up time is set on the database's clock, so recovering the workflow on a host whose clock differs doesn't move it.
If called from outside a workflow, or from within a step, it behaves like a regular `Thread.sleep`, unless `suspend` is `true`, which throws `IllegalStateException` there.

**Parameters:**
- **duration**: The duration to sleep.
- **suspend**: If `true`, [suspend the workflow](../tutorials/workflow-tutorial.md#suspending-workflows) until the sleep ends, instead of keeping it in memory. A sleep with at most one second left doesn't suspend. Requires [`withSuspendMode`](./lifecycle.md#dbosconfig) and the DBOS Enterprise Extensions; otherwise throws `IllegalStateException`. Defaults to `false`.

### writeStream

```java
void writeStream(String key, Object value)
void writeStream(String key, Object value, SerializationStrategy serialization)
```

Append a value to a named stream owned by the current workflow. Must be called from within a workflow or step. Consumers read the stream in order via [`readStream`](#readstream).

**Parameters:**
- **key**: The stream name within this workflow. A workflow may have multiple independent streams identified by different keys.
- **value**: A serializable value to write.
- **serialization**: The [serialization strategy](./methods.md#serialization-strategy) to use. Defaults to `SerializationStrategy.DEFAULT`, which uses the serialization format recorded for the calling workflow. Use `SerializationStrategy.PORTABLE` for cross-language consumers.

### closeStream

```java
void closeStream(String key)
```

Close a stream, signalling to consumers that no more values will be written. Must be called from within a workflow (not a step). After closing, [`readStream`](#readstream) iterators will drain any remaining values and then stop.

**Parameters:**
- **key**: The stream key to close.

### readStream

```java
Iterator<Object> readStream(String workflowId, String key)
```

Read all values written to a stream by the specified workflow. Returns a blocking iterator that stops when the stream is closed or the workflow terminates. Can be called from outside the workflow — typically from a separate thread or external process.
If no workflow with the given ID exists, iterating throws `DBOSNonExistentWorkflowException`.

On PostgreSQL, the iterator wakes up immediately when a new value is written (via `LISTEN`/`NOTIFY`). On CockroachDB, it falls back to polling once per second.

**Parameters:**
- **workflowId**: The ID of the workflow that owns the stream.
- **key**: The stream key to read.

### retrieveWorkflow

```java
<T, E extends Exception> WorkflowHandle<T, E> retrieveWorkflow(String workflowId)
```

Retrieve the [handle](./workflows-steps.md#workflowhandle) of a workflow.

**Parameters**:
- **workflowId**: The ID of the workflow whose handle to retrieve.

### getResult

```java
<T, E extends Exception> T getResult(String workflowId) throws E
```

Wait for the workflow to complete and return its result, or rethrow the exception it threw.
This is a convenience alternative to `retrieveWorkflow(workflowId).getResult()`.

**Parameters:**
- **workflowId**: The ID of the workflow whose result to retrieve.

### patch

```java
boolean patch(String patchName)
```

Insert a patch marker at the current point in workflow history.
Returns `true` if it was successfully inserted or `false` if there is already a checkpoint present at this point in history. 
Used to safely upgrade workflow code, see the [patching tutorial](../tutorials/upgrading-workflows.md) for more detail.

### deprecatePatch

```java
boolean deprecatePatch(String patchName)
```

Safely bypass a patch marker at the current point in workflow history if present. 
Always returns `true`.
Used to safely deprecate patches, see the [patching tutorial](../tutorials/upgrading-workflows.md) for more detail.

## Enqueueing Workflows by Name

### enqueueWorkflow

```java
<T, E extends Exception> WorkflowHandle<T, E> enqueueWorkflow(
    EnqueueOptions options, Object[] args)
<T, E extends Exception> WorkflowHandle<T, E> enqueueWorkflow(
    EnqueueOptions options, Object[] positionalArgs, Map<String, Object> namedArgs)
```

Enqueue a workflow by name, without a reference to its function, and return a handle to it.
This takes the same [`EnqueueOptions`](./client.md#enqueueoptions) as [`DBOSClient.enqueueWorkflow`](./client.md#enqueueworkflow) and writes the same database record, so the enqueued workflow may be implemented by another process, another application sharing this system database, or an application written in another language.

Unlike [`startWorkflow`](./workflows-steps.md#startworkflow), the options are not validated against this process's registered workflows and queues.
If no application version is set, the workflow is only dequeued by an executor running the owning application's latest version.
The enqueued workflow is owned by this application unless [`EnqueueOptions.withApplicationName`](./client.md#enqueueoptions) names another one; see [Sharing a System Database](../../explanations/sharing-a-system-database.md).

`enqueueWorkflow` may be called from inside a workflow, where the enqueued workflow is recorded as a child: if the calling workflow is recovered, it gets a handle to the original child rather than enqueueing a second one.
It may not be called from inside a step; doing so throws `IllegalStateException`.
Inside a workflow, the enqueued workflow's timeout is resolved as for `startWorkflow`: unless `EnqueueOptions` sets one, it inherits the calling workflow's timeout; `withNoTimeout()` declines it.

**Parameters:**
- **options**: The workflow name, queue, and other options; see [`EnqueueOptions`](./client.md#enqueueoptions).
- **args** / **positionalArgs**: The workflow's positional arguments.
- **namedArgs**: The workflow's named arguments, for targets that take them (for example, a Python workflow with keyword arguments). Only [portable serialization](../../explanations/portable-workflows.md) carries named arguments, so passing any requires `withSerialization(SerializationStrategy.PORTABLE)` on the options; otherwise the call throws `IllegalArgumentException`.

**Example Syntax:**

```java
var options = new EnqueueOptions("processOrder", "com.example.OrderServiceImpl", QueueName.of("orders"))
    .withApplicationName("order-service");
WorkflowHandle<Object, Exception> handle =
    dbos.enqueueWorkflow(options, new Object[] {"order-123"});
```

## Workflow Management Methods

### WorkflowStatus

Some workflow introspection and management methods return a `WorkflowStatus`.
This object has the following definition:

```java
public record WorkflowStatus(
    // The workflow ID
    String workflowId,
    // The workflow status: ENQUEUED, PENDING, DELAYED, SUSPENDED, SUCCESS, ERROR, CANCELLED, or MAX_RECOVERY_ATTEMPTS_EXCEEDED.
    // UNKNOWN if this version of DBOS doesn't know the stored status; see unknownStatus.
    WorkflowState status,
    // The name of the workflow function
    String workflowName,
    // The class of the workflow function
    String className,
    // The name given to the class instance, if any
    String instanceName,
    // The authenticated user who initiated the workflow, if any
    String authenticatedUser,
    // The assumed role for the workflow execution, if any
    String assumedRole,
    // Roles authenticated for the workflow
    List<String> authenticatedRoles,
    // The deserialized workflow input
    Object[] input,
    // The workflow's output, if any
    Object output,
    // The error the workflow threw, if any
    ErrorResult error,
    // The ID of the executor (process) that most recently executed this workflow
    String executorId,
    // When the workflow was created
    Instant createdAt,
    // The last time the workflow status was updated
    Instant updatedAt,
    // The application version on which this workflow was started
    String appVersion,
    // The application identifier
    String appId,
    // The number of times this workflow has been started
    Integer recoveryAttempts,
    // If this workflow was enqueued, on which queue
    String queueName,
    // The workflow timeout duration, if any
    Duration timeout,
    // The absolute deadline for the workflow, if any
    Instant deadline,
    // When the workflow started executing (after being dequeued), if applicable
    Instant startedAt,
    // The deduplication ID assigned to this workflow, if any
    String deduplicationId,
    // The priority assigned to this workflow in its queue, if any
    Integer priority,
    // The queue partition key, if any
    String queuePartitionKey,
    // The ID of the workflow this was forked from, if any
    String forkedFrom,
    // The parent workflow ID if this is a child workflow, if any
    String parentWorkflowId,
    // Whether another workflow has been forked from this one
    Boolean wasForkedFrom,
    // Time until which the workflow is delayed before starting
    Instant delayUntil,
    // When the workflow completed (terminal states only)
    Instant completedAt,
    // The serialization format used for the workflow's inputs/outputs
    String serialization,
    // Custom key-value metadata attached to the workflow
    Map<String, Object> attributes,
    // The name of the schedule that started this workflow, if any
    String scheduleName,
    // The application that owns this workflow, or null if no application owns it
    String applicationName,
    // Whether this is a debounced workflow, whose deduplication ID is its debounce key
    Boolean isDebounced,
    // The latest a debounced workflow's start may be pushed back to, or null for no cap
    Instant debounceDeadline,
    // The stored status when status is UNKNOWN, such as one a newer version wrote; null otherwise
    String unknownStatus
)
```

See [Sharing a System Database](../../explanations/sharing-a-system-database.md) for how applications own workflows.

### listWorkflows

```java
List<WorkflowStatus> listWorkflows(ListWorkflowsInput input)
```

Retrieve a list of [`WorkflowStatus`](#workflowstatus) of all workflows matching specified criteria.

### ListWorkflowsInput

`ListWorkflowsInput` is a with-based configuration record for filtering and customizing workflow queries.  All fields are optional.

**`with` Methods:**

Many filters accept either a single value or a list. Single-value overloads are provided for convenience.

#### withWorkflowIds

```java
ListWorkflowsInput withWorkflowIds(String workflowId)
ListWorkflowsInput withWorkflowIds(List<String> workflowIds)
```

Filter by one or more workflow IDs.

#### withClassName

```java
ListWorkflowsInput withClassName(String className)
```

Filter workflows by the class name containing the workflow function.

#### withInstanceName

```java
ListWorkflowsInput withInstanceName(String instanceName)
```

Filter workflows by the instance name of the class.

#### withWorkflowName

```java
ListWorkflowsInput withWorkflowName(String workflowName)
ListWorkflowsInput withWorkflowName(List<String> workflowNames)
```

Filter workflows by the workflow function name.

#### withAuthenticatedUser

```java
ListWorkflowsInput withAuthenticatedUser(String authenticatedUser)
ListWorkflowsInput withAuthenticatedUser(List<String> authenticatedUsers)
```

Filter workflows run by this authenticated user.

#### withStartTime

```java
ListWorkflowsInput withStartTime(Instant startTime)
```

Retrieve workflows created after this timestamp.

#### withEndTime

```java
ListWorkflowsInput withEndTime(Instant endTime)
```

Retrieve workflows created before this timestamp.

#### withStatus

```java
ListWorkflowsInput withStatus(WorkflowState... statuses)
ListWorkflowsInput withStatus(List<WorkflowState> statuses)
```

Filter workflows by status. Status must be one of: `ENQUEUED`, `PENDING`, `DELAYED`, `SUSPENDED`, `SUCCESS`, `ERROR`, `CANCELLED`, `MAX_RECOVERY_ATTEMPTS_EXCEEDED`, or `UNKNOWN`, which matches every workflow whose status this version of DBOS doesn't know.

#### withApplicationVersion

```java
ListWorkflowsInput withApplicationVersion(String applicationVersion)
ListWorkflowsInput withApplicationVersion(List<String> applicationVersions)
```

Retrieve workflows tagged with this application version.

#### withLimit

```java
ListWorkflowsInput withLimit(Integer limit)
```

Retrieve up to this many workflows.

#### withOffset

```java
ListWorkflowsInput withOffset(Integer offset)
```

Skip this many workflows from the results returned (for pagination).

#### withSortDesc

```java
ListWorkflowsInput withSortDesc(Boolean sortDesc)
```

Sort the results in descending (true) or ascending (false) order by workflow creation time.

#### withExecutorIds

```java
ListWorkflowsInput withExecutorIds(String executorId)
ListWorkflowsInput withExecutorIds(List<String> executorIds)
```

Retrieve workflows that ran on these executor processes.

#### withQueueName

```java
ListWorkflowsInput withQueueName(String queueName)
ListWorkflowsInput withQueueName(List<String> queueNames)
```

Retrieve workflows that were enqueued on these queues.

#### withWorkflowIdPrefix

```java
ListWorkflowsInput withWorkflowIdPrefix(String workflowIdPrefix)
ListWorkflowsInput withWorkflowIdPrefix(List<String> workflowIdPrefixes)
```

Filter workflows whose IDs start with the specified prefix.

#### withQueuesOnly

```java
ListWorkflowsInput withQueuesOnly(Boolean queuedOnly)
```

Select only workflows that were enqueued.

#### withLoadInput

```java
ListWorkflowsInput withLoadInput(Boolean value)
```

Controls whether to load workflow input data (default: true).

#### withLoadOutput

```java
ListWorkflowsInput withLoadOutput(Boolean value)
```

Controls whether to load workflow output data (results and errors) (default: true).

#### withForkedFrom

```java
ListWorkflowsInput withForkedFrom(String workflowId)
ListWorkflowsInput withForkedFrom(List<String> workflowIds)
```

Filter to workflows that were forked from the specified workflow(s).

#### withParentWorkflowId

```java
ListWorkflowsInput withParentWorkflowId(String parentWorkflowId)
ListWorkflowsInput withParentWorkflowId(List<String> parentWorkflowIds)
```

Filter to workflows that are children of the specified parent workflow(s).

#### withWasForkedFrom

```java
ListWorkflowsInput withWasForkedFrom(Boolean wasForkedFrom)
```

Filter to workflows from which another workflow was forked.

#### withIsFork

```java
ListWorkflowsInput withIsFork(Boolean isFork)
```

Filter to workflows that are forks of another workflow (`true`), or that are not (`false`).

#### withHasParent

```java
ListWorkflowsInput withHasParent(Boolean hasParent)
```

Filter to workflows that have a parent workflow.

#### withCompletedAfter

```java
ListWorkflowsInput withCompletedAfter(Instant completedAfter)
```

Filter to workflows that completed after this timestamp.

#### withCompletedBefore

```java
ListWorkflowsInput withCompletedBefore(Instant completedBefore)
```

Filter to workflows that completed before this timestamp.

#### withDequeuedAfter

```java
ListWorkflowsInput withDequeuedAfter(Instant dequeuedAfter)
```

Filter to workflows that were dequeued (started execution) after this timestamp.

#### withDequeuedBefore

```java
ListWorkflowsInput withDequeuedBefore(Instant dequeuedBefore)
```

Filter to workflows that were dequeued (started execution) before this timestamp.

#### withScheduleName

```java
ListWorkflowsInput withScheduleName(String scheduleName)
ListWorkflowsInput withScheduleName(List<String> scheduleNames)
```

Retrieve workflows started by these [schedules](#schedule-management-methods).

#### withApplicationName

```java
ListWorkflowsInput withApplicationName(String applicationName)
ListWorkflowsInput withApplicationName(List<String> applicationNames)
```

Retrieve workflows owned by these applications, plus workflows no application owns.
If unset, only this application's workflows (and unowned ones) are listed, unless the query is filtered by [workflow ID](#withworkflowids), which is never narrowed by default; pass an empty list to list every application's workflows.
See [Sharing a System Database](../../explanations/sharing-a-system-database.md).

#### withAttributes

```java
ListWorkflowsInput withAttributes(Map<String, Object> attributes)
```

Filter to workflows whose custom attributes contain all the specified key-value pairs (PostgreSQL `@>` containment check using a GIN index). Pass a map with the subset of attributes to match.


### listWorkflowSteps

```java
List<StepInfo> listWorkflowSteps(String workflowId)
List<StepInfo> listWorkflowSteps(String workflowId, Integer limit, Integer offset)
```

Retrieve the execution steps of a workflow.
The `limit` and `offset` parameters support pagination over large step lists.
This is a list of `StepInfo` objects, with the following structure:

```java
StepInfo(
    // The sequential ID of the step within the workflow
    int functionId,
    // The name of the step function
    String functionName,
    // The output returned by the step, if any
    Object output,
    // The error returned by the step, if any
    ErrorResult error,
    // If the step starts or retrieves the result of a workflow, its ID
    String childWorkflowId,
    // When the step started executing
    Instant startedAt,
    // When the step completed
    Instant completedAt,
    // The serialization format used for the step's output
    String serialization,
    // The application that ran this step, or null if no application owns it.
    // Usually the owner of the step's workflow, but a workflow resumed or forked
    // by another application records its new steps under that application.
    String applicationName
)
```

### getWorkflowStatus

```java
Optional<WorkflowStatus> getWorkflowStatus(String workflowId)
```

Retrieve the [`WorkflowStatus`](#workflowstatus) of a single workflow by ID.

### cancelWorkflow

```java
void cancelWorkflow(String workflowId)
void cancelWorkflow(String workflowId, boolean cancelChildren)
void cancelWorkflows(List<String> workflowIds)
void cancelWorkflows(List<String> workflowIds, boolean cancelChildren)
```

Cancel one or more workflows. This sets their status to `CANCELLED` and preempts execution (interrupting at the beginning of the next step). A cancelled workflow keeps its queue, partition key, and priority, so [resuming](#resumeworkflow) it puts it back where it was.

A workflow can't cancel itself: called from inside a workflow, or one of its steps, with the calling workflow among the targets, this throws `IllegalArgumentException` and cancels nothing.
From a workflow body, the refusal is recorded as the call's step, so a recovered workflow throws it again.
A workflow that wants to stop should return or throw instead.

**Parameters:**
- **cancelChildren**: If `true`, recursively cancel all descendant workflows spawned by the cancelled workflow(s). Defaults to `false`.

### resumeWorkflow

```java
<T, E extends Exception> WorkflowHandle<T, E> resumeWorkflow(String workflowId)
<T, E extends Exception> WorkflowHandle<T, E> resumeWorkflow(String workflowId, String queueName)
<T, E extends Exception> WorkflowHandle<T, E> resumeWorkflow(String workflowId, String queueName, String queuePartitionKey)
List<WorkflowHandle<Object, Exception>> resumeWorkflows(List<String> workflowIds)
List<WorkflowHandle<Object, Exception>> resumeWorkflows(List<String> workflowIds, String queueName)
List<WorkflowHandle<Object, Exception>> resumeWorkflows(List<String> workflowIds, String queueName, String queuePartitionKey)
```

Resume one or more workflows from their last completed step. You can use this to resume workflows that are cancelled or have exceeded their maximum recovery attempts.

Resuming a workflow sets it back to `ENQUEUED`, on `queueName` if given, otherwise on the queue it was on, or on the DBOS internal queue if it wasn't on one.
The internal queue has no flow control, so a workflow resumed there starts as soon as an executor dequeues it.
The workflow keeps its partition key unless you name another; naming only a partition key moves it to that partition of its own queue.
This works on a workflow that is already `ENQUEUED`, so you can also use it to move an enqueued workflow to another queue or partition, or to move a workflow stranded on a deleted or [newly partitioned](./queues.md#queueoptions) queue.
A resumed workflow keeps its application version, so it runs only on an executor of that version.
Workflows that already completed with `SUCCESS` or `ERROR` are left unchanged; to run one of them again, [rewind](#rewindworkflow) or [fork](#forkworkflow) it.

A workflow can't resume itself: called from inside a workflow, or one of its steps, with the calling workflow among the targets, this throws `IllegalArgumentException` and resumes nothing.
It also throws `IllegalArgumentException`, resuming nothing, if `queueName` names a queue that doesn't exist, or a partition key is given with a named queue that isn't partitioned.

**Parameters:**
- **queueName**: The queue to enqueue the resumed workflow on. If omitted or `null`, the workflow goes back on its own queue, or the DBOS internal queue if it has none.
- **queuePartitionKey**: The partition to enqueue the resumed workflow in. If omitted or `null`, the workflow keeps its own partition key.

### deleteWorkflow

```java
void deleteWorkflow(String workflowId)
void deleteWorkflow(String workflowId, boolean deleteChildren)
void deleteWorkflows(List<String> workflowIds)
void deleteWorkflows(List<String> workflowIds, boolean deleteChildren)
```

Permanently delete one or more workflows and their recorded steps from the database.

A workflow can't delete itself: called from inside a workflow, or one of its steps, with the calling workflow among the targets, this throws `IllegalArgumentException` and deletes nothing.

**Parameters:**
- **deleteChildren**: If `true`, also delete all child workflows spawned by the deleted workflow(s). Defaults to `false`.

### forkWorkflow

```java
<T, E extends Exception> WorkflowHandle<T, E> forkWorkflow(String workflowId, int startStep)
<T, E extends Exception> WorkflowHandle<T, E> forkWorkflow(String workflowId, int startStep, ForkOptions options)
```

```java
public record ForkOptions(
    String forkedWorkflowId,
    String applicationVersion,
    Duration timeout,       // null means no timeout
    String queueName,
    String queuePartitionKey
) {
    ForkOptions withForkedWorkflowId(String forkedWorkflowId);
    ForkOptions withApplicationVersion(String applicationVersion);
    ForkOptions withTimeout(Duration timeout);
    ForkOptions withTimeout(long value, TimeUnit unit);
    ForkOptions withQueue(QueueName queue);
    ForkOptions withQueue(String queueName);
    ForkOptions withQueue(Queue queue);          // deprecated since 1.1
    ForkOptions withQueuePartitionKey(String queuePartitionKey);
}
```

Start a new execution of a workflow from a specific step. The input step ID (`startStep`) must match the step number of the step returned by workflow introspection. The specified `startStep` is the step from which the new workflow will start, so any steps whose ID is less than `startStep` will not be re-executed.

**Parameters:**
- **workflowId**: The ID of the workflow to fork
- **startStep**: The step from which to fork the workflow
- **options**:
  - **forkedWorkflowId**: The workflow ID for the newly forked workflow (if not provided, generate a UUID)
  - **applicationVersion**: The application version for the forked workflow (inherited from the original if not provided)
  - **timeout**: A `Duration` timeout for the forked workflow. Pass `null` for no timeout.
  - **queueName**: The queue to enqueue the forked workflow on. Defaults to the original's queue, or the DBOS internal queue if it had none. Set it with `withQueue(QueueName)` or `withQueue(String)`; `withQueue(Queue)` is *(deprecated since 1.1)*.
  - **queuePartitionKey**: Partition key for the queue (only for partitioned queues). Defaults to the original's.

The forked workflow also keeps the original's priority.
`forkWorkflow` throws `IllegalArgumentException` if the options name a queue that doesn't exist, or a partition key with a named queue that isn't partitioned.

### rewindWorkflow

```java
<T, E extends Exception> WorkflowHandle<T, E> rewindWorkflow(String workflowId, int startStep)
<T, E extends Exception> WorkflowHandle<T, E> rewindWorkflow(String workflowId, int startStep, RewindOptions options)
```

```java
public record RewindOptions(
    String applicationVersion,
    String queueName,
    String queuePartitionKey
) {
    RewindOptions withApplicationVersion(String applicationVersion);
    RewindOptions withQueue(QueueName queue);
    RewindOptions withQueue(String queueName);
    RewindOptions withQueuePartitionKey(String queuePartitionKey);
}
```

Rewind a workflow to a specific step and run it again from that step, keeping its workflow ID.
DBOS discards the workflow's recorded steps from `startStep` on, then re-enqueues the workflow so it re-executes from that step.
Steps before `startStep` are not re-executed; their recorded outputs are replayed.
The input step ID must match the `functionId` of the step returned by [`listWorkflowSteps`](#listworkflowsteps).
A `startStep` of `0` discards the workflow's entire history, so it re-executes from the beginning.

Unlike [`forkWorkflow`](#forkworkflow), which creates a new workflow with a new ID, rewind replays the workflow in place.
Other workflows and clients can keep sending messages to, reading events from, and reading streams from the same workflow ID.

Only a workflow in a terminal state (`SUCCESS`, `ERROR`, `CANCELLED`, or `MAX_RECOVERY_ATTEMPTS_EXCEEDED`) can be rewound.
To rewind a workflow that is still running, [cancel](#cancelworkflow) it first.

Rewinding a workflow:
- Clears its recorded output or error.
- Discards events it set at or after `startStep`, restoring each such event to the last value it set before `startStep` (or removing it if there is none).
- Deletes messages it consumed at or after `startStep`, as well as any unconsumed messages. A message consumed before the system database reached migration 121 (DBOS Java 1.3), or by a DBOS version that doesn't record the consuming step, such as a 1.2 executor, can't be matched to the step that consumed it, so it stays consumed, and a replayed `recv` past `startStep` waits for a new message instead.
- Does not modify streamed values. New values are appended to the end of existing streams, but streams closed at or after `startStep` are reopened.
- Deletes the [step factories'](./workflows-steps.md#step-factories) transaction checkpoints from `startStep` on, so those transactions run again.
- Does not modify child workflows, even those started at or after `startStep`. They keep their IDs, so the replay gets the existing child back instead of starting a new one. To re-run a child, rewind it separately.

Called from a workflow, the rewind is recorded as a step, so a recovered caller does not rewind its target again.

**Parameters:**
- **workflowId**: The ID of the workflow to rewind.
- **startStep**: The first step to discard and run again. `0` re-runs the whole workflow.
- **options**:
  - **applicationVersion**: The application version on which the rewound workflow runs. Useful for "patching" a workflow that failed due to a bug in a previous application version. Defaults to the workflow's current version.
  - **queueName**: The queue on which to enqueue the rewound workflow. Defaults to the workflow's own queue, or the DBOS internal queue, which dequeues it immediately, if it has none.
  - **queuePartitionKey**: The partition key to enqueue the rewound workflow under, if the queue is partitioned. Defaults to the workflow's own key.

**Throws:**
- `DBOSNonExistentWorkflowException` if the workflow does not exist.
- `IllegalArgumentException` if `startStep` is negative, the options name a queue that does not exist, or they name a partition key with a queue that is not partitioned.
- `IllegalStateException` if the workflow is not in a terminal state, or its status changed while it was being rewound. In the second case, retry the rewind.
- `RuntimeException` if a step factory's checkpoints could not be deleted. The workflow is not rewound, and the rewind can be retried.

### updateWorkflowAttributes

```java
void updateWorkflowAttributes(String workflowId, Map<String, Object> attributes)
```

Replace the custom attributes attached to a workflow. Pass `null` or an empty map to clear all attributes.

Safe to call from within a workflow — the update is recorded as a step so it executes exactly once even if the workflow is recovered.

**Parameters:**
- **workflowId**: The ID of the workflow whose attributes to update.
- **attributes**: The new JSON-serializable key-value attributes, or `null`/empty map to clear.

### setWorkflowDelay

```java
void setWorkflowDelay(String workflowId, Duration delay)
void setWorkflowDelay(String workflowId, Instant delayUntil)
```

Pause an enqueued or pending workflow so it will not be dequeued until after the specified duration or absolute time. The workflow's status changes to `DELAYED` while waiting.

**Parameters:**
- **workflowId**: The ID of the workflow to delay.
- **delay**: How long from now to delay the workflow.
- **delayUntil**: The absolute time until which to delay the workflow.

### listApplicationVersions

```java
List<VersionInfo> listApplicationVersions()
```

Return all registered application versions, ordered by timestamp descending.

```java
public record VersionInfo(
    // The generated version ID
    String versionId,
    // The human-readable version name (e.g., "v1.2.3")
    String versionName,
    // When this version was promoted
    Instant versionTimestamp,
    // When this version record was created
    Instant createdAt,
    // The application that registered this version, or null if no application owns it
    String applicationName
)
```

### getLatestApplicationVersion

```java
VersionInfo getLatestApplicationVersion()
```

Return the most recently promoted application version.

### setLatestApplicationVersion

```java
void setLatestApplicationVersion(String versionName)
```

Promote a version by name to be the latest application version. Used during blue-green deployments to control which version new workflows are assigned to. See [upgrading workflows](../tutorials/upgrading-workflows.md) for more detail.

## Schedule Management Methods

These methods manage [`WorkflowSchedule`](#workflowschedule) records that periodically invoke workflows on a cron schedule. All schedule methods require DBOS to be launched first.

### WorkflowSchedule

```java
public record WorkflowSchedule(
    String id,                // Generated schedule ID (read-only; null on creation)
    String scheduleName,      // Unique name for this schedule
    String workflowName,      // Name of the workflow function to invoke
    String className,         // Class containing the workflow (use @WorkflowClassName for a portable name)
    String cron,              // Cron expression (Spring 5.3+ format)
    ScheduleStatus status,    // ACTIVE or PAUSED
    Object context,           // Optional context object passed to the workflow
    Instant lastFiredAt,      // When the schedule last fired (read-only)
    boolean automaticBackfill,// If true, missed firings are retroactively started on launch
    ZoneId cronTimezone,      // Timezone for interpreting the cron expression (defaults to UTC)
    String queueName,         // Queue to enqueue scheduled workflows on
    String applicationName    // Application that owns the schedule and runs its workflows
)
```

**Constructors:**

```java
new WorkflowSchedule(String scheduleName, String workflowName, String className, String cron)
```

Creates an `ACTIVE` schedule with no backfill, UTC timezone, and no queue override.

**`with` Methods:**

- **`withScheduleName(String name)`** — Change the schedule's unique name.
- **`withWorkflowName(String name)`** — Change the target workflow function name.
- **`withClassName(String name)`** — Change the target class name.
- **`withCron(String cron)`** — Change the cron expression.
- **`withStatus(ScheduleStatus status)`** — Set `ACTIVE` or `PAUSED`.
- **`withContext(Object context)`** — Attach a context object, serialized and passed to the workflow as its third argument.
- **`withAutomaticBackfill(boolean value)`** — If `true`, any firings missed while the app was down are retroactively started when the app launches.
- **`withCronTimezone(ZoneId timezone)`** — Interpret the cron expression in this timezone instead of UTC.
- **`withQueueName(String queueName)`** — Enqueue scheduled executions on this queue.
- **`withApplicationName(String applicationName)`** — The application that owns the schedule and runs its workflows. Defaults to the creating application. Schedule names are unique across all applications sharing a system database: creating or applying a schedule whose name a different application owns throws [`DBOSApplicationNameConflictException`](#dbosapplicationnameconflictexception). See [Sharing a System Database](../../explanations/sharing-a-system-database.md).

```java
public enum ScheduleStatus { ACTIVE, PAUSED }
```

### applySchedules

```java
void applySchedules(WorkflowSchedule... schedules)
void applySchedules(List<WorkflowSchedule> schedules)
```

Atomically create or update a set of schedules in one transaction. Existing schedules are upserted by name: all definition fields are replaced with the new declaration's values (so any optional setting left unset is cleared, e.g. an omitted queue name reverts the schedule to the default scheduler queue), while the schedule's status and last-fired time are preserved. This is the recommended way to declare schedules at application startup — call it once after `dbos.launch()` and it will always reflect your current schedule definitions.

### createSchedule

```java
void createSchedule(WorkflowSchedule schedule)
```

Create a single schedule. Throws if a schedule with the same `scheduleName` already exists.

### getSchedule

```java
Optional<WorkflowSchedule> getSchedule(String name)
```

Retrieve a schedule by name. Returns empty if not found.

### listSchedules

```java
List<WorkflowSchedule> listSchedules(List<ScheduleStatus> status, List<String> workflowName, List<String> namePrefix)
List<WorkflowSchedule> listSchedules(List<ScheduleStatus> status, List<String> workflowName, List<String> namePrefix, List<String> applicationName)
```

List schedules with optional filters. Pass `null` for any filter to skip it.

**Parameters:**
- **status**: Filter by `ScheduleStatus.ACTIVE` or `ScheduleStatus.PAUSED`.
- **workflowName**: Filter by workflow function name.
- **namePrefix**: Filter by schedule name prefix.
- **applicationName**: List schedules owned by these applications, plus schedules no application owns. If `null` (or omitted), lists this application's schedules; pass an empty list to list every application's schedules.

### pauseSchedule

```java
void pauseSchedule(String name)
```

Pause a schedule. A paused schedule does not fire until resumed.

### resumeSchedule

```java
void resumeSchedule(String name)
```

Resume a paused schedule.

### deleteSchedule

```java
void deleteSchedule(String name)
```

Delete a schedule by name. No-op if the schedule does not exist.

### backfillSchedule

```java
List<WorkflowHandle<Object, Exception>> backfillSchedule(String scheduleName, Instant start, Instant end)
```

Manually enqueue all executions of a schedule that would have fired between `start` (exclusive) and `end` (exclusive). Uses the same deterministic workflow IDs as the live scheduler, so already-executed times are skipped. Useful for recovering from outages when automatic backfill is not enabled.

### triggerSchedule

```java
<T, E extends Exception> WorkflowHandle<T, E> triggerSchedule(String scheduleName)
```

Immediately fire a scheduled workflow outside its normal cron cadence. Returns a handle to the enqueued execution.


## Debouncing

You can create a `Debouncer` to debounce your workflows.
Debouncing delays workflow execution until some time has passed since the workflow was last called.
This is useful for preventing wasted work when a workflow may be triggered multiple times in quick succession.
For example, if a user is editing an input field, you can debounce their changes to execute a processing workflow only after they haven't edited the field for some time.

### Debouncer

Obtain a `Debouncer` via `dbos.debouncer()`:

```java
<R> Debouncer<R> debouncer()
```

`Debouncer<R>` is an immutable builder. Configure it with the following methods before calling `debounce`:

- **`withDebounceTimeout(Duration debounceTimeout)`**: Set an absolute cap on how long the debouncer may keep absorbing calls for a single key. After this duration elapses from the first call, the user workflow starts regardless of further incoming calls.
- **`withQueue(QueueName queue)`** / **`withQueue(String queueName)`**: The queue the user workflow waits and runs on. Without one, it uses the DBOS internal queue. The queue can't be [partitioned](../tutorials/queue-tutorial.md#partitioning-queues): the debouncer enqueues the user workflow without a partition key. `withQueue(Queue queue)` is *(deprecated since 1.1)*.
- **`withAppVersion(String appVersion)`**: Target a specific application version for the user workflow.
- **`withPriority(Integer priority)`**: Set the priority for the user workflow. A negative priority throws `IllegalArgumentException` when set. A priority requires a queue: if a priority is set without `withQueue`, `debounce` throws `IllegalArgumentException`.
- **`withTimeout(Duration timeout)`**: Set a timeout for every user workflow this debouncer starts, timed from when that workflow is dequeued. It takes precedence over a timeout set with [`WorkflowOptions`](./workflows-steps.md#workflowoptions) around the `debounce` call, which applies when this isn't set. A zero or negative timeout throws `IllegalArgumentException` when set.
- **`withDeduplicationId(String deduplicationId)`** *(deprecated since 1.1)*: Ignored since 1.2. The debounced workflow holds its debounce key as its deduplication ID.

The user workflow never inherits the calling workflow's timeout or deadline, and a deadline set with `WorkflowOptions` around the call is ignored, because the workflow may start long after the call.

The debouncer decides how its workflow starts, so `debounce` inside a [`WorkflowOptions`](./workflows-steps.md#workflowoptions) block that sets `WorkflowIdReusePolicy.REJECT` throws `IllegalArgumentException`. The block's workflow ID is used up by the refused call.

### debouncer.debounce

```java
<E extends Exception> WorkflowHandle<Void, E> debounce(
    String debounceKey, Duration debouncePeriod, ThrowingRunnable<E> wfLambda)

<E extends Exception> WorkflowHandle<R, E> debounce(
    String debounceKey, Duration debouncePeriod, ThrowingSupplier<R, E> wfLambda)
```

Submit a workflow for execution but delay it by `debouncePeriod`. Returns a handle to the workflow.
The workflow may be debounced again, which further delays its execution (up to `debounceTimeout`).
When the workflow eventually executes, it uses the **last** set of inputs passed into `debounce`.
Once the delay expires and the workflow becomes `ENQUEUED`, the next call to `debounce` starts the debouncing process again for a new workflow execution, even if the first workflow is still waiting on a busy queue.

The first call on a key enqueues the user workflow itself in the `DELAYED` state on its queue, with `workflowName-debounceKey` as its [deduplication ID](../tutorials/queue-tutorial.md#deduplication).
Each later call on the key resets its start to `debouncePeriod` after that call, never past the debounce timeout, and replaces its arguments.
When the delay expires, the workflow becomes `ENQUEUED`, releases the key, and runs like any other queued workflow.

**Parameters:**
- **debounceKey**: A key used to group workflow executions that will be debounced together. For example, if the debounce key is set to customer ID, each customer's workflows are debounced separately.
- **debouncePeriod**: Inactivity window before the user workflow runs; each call resets it. Must be positive.
- **wfLambda**: A lambda calling exactly one `@Workflow` method on a registered proxy.

**Example Syntax:**

```java
var dbos = new DBOS(config);
MyService svc = dbos.registerProxy(MyService.class, new MyServiceImpl());
dbos.launch();

var debouncer = dbos.<String>debouncer()
    .withDebounceTimeout(Duration.ofMinutes(5));

// Each time a user submits input, debounce the processInput workflow.
// The workflow will run 60 seconds after the user stops submitting.
WorkflowHandle<String, Exception> handle = debouncer.debounce(
    userId,
    Duration.ofSeconds(60),
    () -> svc.processInput(userInput));
String result = handle.getResult();
```

## DBOS Context Variables

### workflowId

```java
static String workflowId()
```

Retrieve the ID of the current workflow. Returns `null` if not called from a workflow or step.

### stepId

```java
static Integer stepId()
```

Returns the unique ID of the current step within its workflow. Returns `null` if not called from a step.

### inWorkflow

```java
static boolean inWorkflow();
```

Return `true` if the current calling context is executing a workflow, or `false` otherwise.

### inStep

```java
static boolean inStep();
```

Return `true` if the current calling context is executing a workflow step, or `false` otherwise.

### authenticatedUser

```java
static @Nullable String authenticatedUser()
```

Return the authenticated user associated with the current workflow, or `null` if none was set. Must be called from within a workflow or step.

### assumedRole

```java
static @Nullable String assumedRole()
```

Return the assumed role for the current workflow execution, or `null` if none was set. Must be called from within a workflow or step.

### authenticatedRoles

```java
static @Nullable List<String> authenticatedRoles()
```

Return the list of authenticated roles for the current workflow, or `null` if none were set. Must be called from within a workflow or step.

## Timeout

`Timeout` is a sealed interface used by `StartWorkflowOptions` and `WorkflowOptions` to control how inherited timeouts are handled.

```java
import dev.dbos.transact.workflow.Timeout;
```

**Factory methods:**

- **`Timeout.of(Duration duration)`** — Set an explicit timeout of the given duration.
- **`Timeout.of(long value, TimeUnit unit)`** — Set an explicit timeout.
- **`Timeout.none()`** — Run without a timeout, and don't inherit the calling workflow's deadline. A deadline set on the same options still applies.
- **`Timeout.inherit()`** — Bound the workflow by the calling workflow's deadline, if any (the default behavior when no timeout is set). Outside a workflow, this means no timeout.

A child workflow inherits its parent's deadline, not its timeout: a queued child doesn't start a fresh copy of the parent's timeout when it is dequeued.

**Example:**

```java
// Detach a child workflow from the parent's deadline
dbos.startWorkflow(() -> proxy.longRunningChild(),
    new StartWorkflowOptions().withTimeout(Timeout.none()));
```

## WorkflowState

`WorkflowState` is an enum representing the possible states of a workflow. It is used in [`WorkflowStatus`](#workflowstatus) and [`ListWorkflowsInput`](#listworkflowsinput).

```java
import dev.dbos.transact.workflow.WorkflowState;
```

```java
public enum WorkflowState {
    PENDING,    // Currently executing
    SUCCESS,    // Completed successfully
    ERROR,      // Threw an unhandled exception
    MAX_RECOVERY_ATTEMPTS_EXCEEDED,  // Crashed too many times; requires manual intervention
    CANCELLED,  // Cancelled by cancelWorkflow()
    ENQUEUED,   // Waiting on a queue to be dequeued
    DELAYED,    // Waiting until a delay expires before being dequeued
    SUSPENDED,  // Suspended while waiting; see Suspending Workflows
    UNKNOWN     // A status this version of DBOS doesn't know, such as one a newer version wrote
}
```

`WorkflowState.isActive()` returns `true` for `PENDING`, `ENQUEUED`, `DELAYED`, and [`SUSPENDED`](../tutorials/workflow-tutorial.md#suspending-workflows).
`WorkflowState.isTerminal()` returns `true` for `SUCCESS`, `ERROR`, `CANCELLED`, and `MAX_RECOVERY_ATTEMPTS_EXCEEDED`.

`UNKNOWN` is never stored: DBOS reports it when it reads a status it doesn't know, such as one a newer DBOS version wrote, names that status in `WorkflowStatus.unknownStatus()`, and leaves it stored as it is.
`unknownStatus()` is `null` for every other status.
Since DBOS can't tell whether such a workflow is still running, `UNKNOWN` is neither active nor terminal: waiting for its result keeps waiting, and rewinding it is refused.

## Serialization Strategy

Several DBOS methods accept an optional `SerializationStrategy` parameter that controls how data is serialized.
This is useful for cross-language interoperability&mdash;for example, if a TypeScript or Python DBOS application needs to read events or messages set by a Java application.

```java
import dev.dbos.transact.workflow.SerializationStrategy;
```

The available strategies are:

- **`SerializationStrategy.DEFAULT`**: Uses the serializer configured in [`DBOSConfig`](./lifecycle.md#custom-serialization) (defaults to Jackson).
  Inside a workflow, `send`, `sendBulk`, `setEvent`, and `writeStream` instead use the serialization format recorded for the running workflow, so a workflow started with portable serialization writes portable messages, events, and stream values by default.
- **`SerializationStrategy.PORTABLE`**: Uses a portable JSON format (`portable_json`) that can be deserialized by DBOS applications in any language.
- **`SerializationStrategy.NATIVE`**: Explicitly uses the native Java Jackson serializer (`java_jackson`).

## Alert Handlers

Alert handlers let you receive [alerts](../../conductor/alerting.md) from Conductor — such as workflow failures, slow queues, or unresponsive applications — and route them to your observability infrastructure (logging, metrics, PagerDuty, etc.).

### registerAlertHandler

```java
void registerAlertHandler(AlertHandler handler)
```

Register a handler to receive [alerts](../../conductor/alerting.md) from Conductor. Must be called **before** `dbos.launch()`.
An application has one alert handler; calling `registerAlertHandler` again replaces the previously registered handler.
If no handler is registered, alerts are logged automatically.

```java
@FunctionalInterface
public interface AlertHandler {
  void invoke(String name, String message, Map<String, String> metadata);
}
```

**Parameters:**
- **name**: The type of alert rule. One of `WorkflowFailure`, `SlowQueue`, or `UnresponsiveApplication`.
- **message**: A human-readable description of the alert.
- **metadata**: Additional key-value context about the alert. The keys depend on the rule type; see [Receiving Alerts](../../conductor/alerting.md#receiving-alerts).

**Example:**

```java
DBOS dbos = new DBOS(config);
dbos.registerAlertHandler((name, message, metadata) ->
    logger.warn("DBOS alert [{}]: {} {}", name, message, metadata));
dbos.launch();
```

## Exceptions

### DBOSApplicationNameConflictException

```java
public class DBOSApplicationNameConflictException extends RuntimeException {
    String kind();   // "Queue", "Schedule", or "Application version"
    String name();   // The name both applications claim
    String owner();  // The application that already owns the name
}
```

Thrown when registering a queue, creating or applying a schedule, or promoting an application version whose name is already owned by a different application sharing the system database.
Queue, schedule, and version names are unique across all applications sharing a system database.
Either choose a different name or, if the owning application was renamed, transfer its rows first with [`dbosctl sysdb rename-application`](../../conductor/reference/dbosctl.md#dbosctl-sysdb-rename-application) or [`DBOSClient.renameApplication`](./client.md#renameapplication).
See [Sharing a System Database](../../explanations/sharing-a-system-database.md).

### DBOSSystemDatabaseException

```java
public class DBOSSystemDatabaseException extends RuntimeException {
    String sqlState();
    Throwable databaseException();  // deprecated since 1.1
}
```

Thrown when a system database operation fails and DBOS will not retry it any further.
This covers two different situations, which `sqlState()` distinguishes:

- **Connectivity failures** are retried first, so one arriving here means the database stayed unreachable across many attempts.
- **Failures that retrying cannot fix**, such as a constraint violation or a missing table, are not retried and are thrown immediately.

**Methods:**
- **`sqlState()`**: The SQLSTATE of the underlying failure, or `null` if it carried none.
- **`getCause()`**: The underlying `SQLException`. It is the only level of wrapping, so the database's own exception is always one level down.
- **`databaseException()`** *(deprecated since 1.1)*: Returns the same object as `getCause()`; use `getCause()` instead.

### DBOSStepNondeterminismException

```java
public class DBOSStepNondeterminismException extends RuntimeException {
    String workflowId();  // The ID of the nondeterministic workflow
    int stepId();         // The step that was recorded twice
}
```

Thrown when an execution of a workflow records a step that it already recorded, with a different result.
Only the execution that owns a workflow can record its steps, so the earlier result is that execution's own: the workflow function is not deterministic.
The exception is recorded as the workflow's error.
An execution that has lost its workflow to a cancellation, resumption, recovery, or timeout is instead stopped at its next write, records nothing, and returns the outcome the current owner records.

### DBOSDelayPastLatestInstantException

```java
public class DBOSDelayPastLatestInstantException extends IllegalArgumentException
```

Thrown when a workflow is enqueued with a delay that carries the current time past the largest instant that 64-bit epoch milliseconds can hold, so its release time can't be stored.
Nothing is enqueued.
Whether a delay does so depends on the clock, so a workflow starting a child records this refusal at its step, and a recovery throws it again.

### DBOSWorkflowIdInUseException

```java
public class DBOSWorkflowIdInUseException extends RuntimeException {
    String workflowId();             // The ID the refused call asked for
    WorkflowState workflowStatus();  // The status of the workflow that already holds the ID
    String workflowName();           // The name of the workflow that already holds the ID
}
```

Thrown when a workflow is started or enqueued with [`WorkflowIdReusePolicy.REJECT`](./workflows-steps.md#startworkflowoptions) and a workflow with its ID already exists, in any status.
The existing workflow is left unchanged, and no workflow is created.
A child workflow refused this way is recorded at its parent's step, so a recovered parent throws it again.
