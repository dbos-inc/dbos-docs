---
sidebar_position: 30
title: DBOS Methods & Variables
title_meta: DBOS Go Methods API Reference
description: API reference for the DBOS Go functions that enqueue and manage workflows, send messages, stream data, and create schedules.
toc_max_heading_level: 3
---

Use these package-level functions to enqueue and manage workflows, exchange messages, work with streams and external storage, and manage schedules and application versions.

The first parameter of each function tells you who can call it — see [Who can do what](./dbos-context.md#who-can-do-what):
- A function taking a **`Client`** accepts a [standalone client](./dbos-context.md#newclient) or any [`Context`](./dbos-context.md#context) (launched or not).
- A function taking a **`Context`** requires a DBOS context; some (like [`Recv`](#recv) or [`SetEvent`](#setevent)) can only be called within a workflow.

## Enqueueing Workflows

### Enqueue

```go
func Enqueue[R any, P any](
    ctx Client,
    queueName string,
    workflowName string,
    input P,
    opts ...EnqueueOption,
) (WorkflowHandle[R], error)
```

Enqueue a workflow for processing and return a [WorkflowHandle](./workflows-steps.md#workflowhandle) to it, similar to [RunWorkflow with the WithQueue option](./workflows-steps.md#withqueue).

The workflow is identified by **name** rather than by function reference, so the enqueueing process does not need to have the workflow registered — this is how you enqueue workflows from a [standalone client](./dbos-context.md#newclient).

Required parameters:

* `ctx`: The DBOS client or context
* `queueName`: The name of the [queue](./queues.md) on which to enqueue the workflow
* `workflowName`: The name of the workflow function being enqueued
* `input`: The input to pass to the workflow

Optional configuration via `EnqueueOption`, documented below.

:::tip Cross-Language Enqueue
To enqueue a workflow on a target application written in another language, pass a [`PortableWorkflowArgs`](#portableworkflowargs) as the input.
This automatically uses portable JSON serialization.
See [Cross-Language Interaction](../../explanations/portable-workflows.md) for details.
:::

**Example syntax:**

```go
type ProcessInput struct {
    TaskID string
    Data   string
}

type ProcessOutput struct {
    Result string
    Status string
}

handle, err := dbos.Enqueue[ProcessOutput](
    client, 
    "process_queue",
    "ProcessWorkflow",
    ProcessInput{TaskID: "task-123", Data: "data"},
    dbos.WithEnqueueTimeout(30 * time.Minute),
    dbos.WithEnqueuePriority(5),
)
if err != nil {
    log.Fatal(err)
}

result, err := handle.GetResult()
if err != nil {
    log.Printf("Workflow failed: %v", err)
} else {
    log.Printf("Result: %+v", result)
}
```

#### WithEnqueueWorkflowID

```go
func WithEnqueueWorkflowID(id string) EnqueueOption
```

The unique ID for the enqueued workflow.
If left undefined, DBOS will generate a [UUID](https://en.wikipedia.org/wiki/Universally_unique_identifier).
Please see [Workflow IDs and Idempotency](../tutorials/workflow-tutorial.md#workflow-ids-and-idempotency) for more information.

#### WithEnqueueWorkflowIDReusePolicy

```go
func WithEnqueueWorkflowIDReusePolicy(policy WorkflowIDReusePolicy) EnqueueOption
```

What to do if a workflow with ID `WithEnqueueWorkflowID` already exists, whatever its status.
Defaults to `WorkflowIDReusePolicyReturnExisting`.

- `dbos.WorkflowIDReusePolicyReturnExisting`: return a handle to the existing workflow without enqueueing a new one.
- `dbos.WorkflowIDReusePolicyReject`: return an error matching `dbos.ErrWorkflowIDInUse` without enqueueing a new workflow or modifying the existing one. The error's `WorkflowID` and `RecordedName` fields describe the existing workflow.

See [`WithWorkflowIDReusePolicy`](./workflows-steps.md#withworkflowidreusepolicy).
On a [sharded system database](../tutorials/sharding.md), `WorkflowIDReusePolicyReject` is not supported for a workflow enqueued from inside another workflow under a different shard key.

#### WithEnqueueApplicationVersion

```go
func WithEnqueueApplicationVersion(version string) EnqueueOption
```

The version of your application that should process this workflow.
If left undefined, a `Context` enqueueing to its own application uses its current application version; otherwise (from a [standalone client](./dbos-context.md#newclient), or when enqueueing to another application with [`WithEnqueueApplicationName`](#withenqueueapplicationname)) the version is left unset and the workflow is dequeued at the owning application's latest registered version.

#### WithEnqueueApplicationName

```go
func WithEnqueueApplicationName(name string) EnqueueOption
```

The application that owns the enqueued workflow, which dequeues and runs it.
Defaults to the enqueueing context's own application.
Use this to run another application's workflows when multiple applications [share a system database](../../explanations/sharing-a-system-database.md); if the applications are written in different languages, also pass a [`PortableWorkflowArgs`](#portableworkflowargs) as the input so the target application can read the arguments.

#### WithEnqueueTimeout

```go
func WithEnqueueTimeout(timeout time.Duration) EnqueueOption
```

Set a timeout for the enqueued workflow.
When the timeout expires, the workflow **and all its children** are cancelled (except if the child's context has been made uncancellable using [`WithoutCancel`](./dbos-context.md#withoutcancel)).
The timeout does not begin until the workflow is dequeued and starts execution.

#### WithEnqueueDeduplicationID

```go
func WithEnqueueDeduplicationID(id string) EnqueueOption
```

At any given time, only one workflow with a specific deduplication ID can be enqueued in the specified queue.
If a workflow with a deduplication ID is currently enqueued or actively executing (status `ENQUEUED` or `PENDING`), subsequent workflow enqueue attempts with the same deduplication ID in the same queue will fail.
This behavior can be changed with [`WithEnqueueDeduplicationPolicy`](#withenqueuededuplicationpolicy).
Deduplication is not supported on a [sharded system database](../tutorials/sharding.md).

#### WithEnqueueDeduplicationPolicy

```go
func WithEnqueueDeduplicationPolicy(policy DeduplicationPolicy) EnqueueOption
```

Set how a colliding deduplication ID is handled.
Requires [`WithEnqueueDeduplicationID`](#withenqueuededuplicationid).
With the default `DeduplicationPolicyReject`, a colliding enqueue fails with a `ErrorCodeQueueDeduplicated` error; with `DeduplicationPolicyReturnExisting`, it instead returns a handle to the existing workflow.
See [`WithDeduplicationPolicy`](./workflows-steps.md#withdeduplicationpolicy).

#### WithEnqueuePriority

```go
func WithEnqueuePriority(priority uint) EnqueueOption
```

The priority of the enqueued workflow in the specified queue.
Workflows with the same priority are dequeued in **FIFO (first in, first out)** order.
Priority values can range from `1` to `2,147,483,647`, where **a low number indicates a higher priority**.
Workflows without assigned priorities have the highest priority and are dequeued before workflows with assigned priorities.

#### WithEnqueueClassName

```go
func WithEnqueueClassName(className string) EnqueueOption
```

The class/namespace name for the target workflow.
Required when enqueueing to Python, TypeScript, or Java targets, which dispatch workflows by (class_name, workflow_name) pair.

#### WithEnqueueConfigName

```go
func WithEnqueueConfigName(configName string) EnqueueOption
```

The config/instance name for the target workflow.
Required when enqueueing to a workflow registered on a configured instance: a Go workflow registered with [`WithInstance`](./workflows-steps.md#withinstance), or a Python, TypeScript, or Java class instance workflow (e.g., Python's [`DBOSConfiguredInstance`](../../python/tutorials/workflow-tutorial.md#workflows-in-classes), TypeScript's [`ConfiguredInstance`](../../typescript/tutorials/workflow-tutorial.md#workflows-in-classes)).
The value must match the instance name used by the target application.

#### WithEnqueueObject

```go
func WithEnqueueObject(objectName, objectID string) EnqueueOption
```

Enqueue a [durable object's workflow method](../tutorials/durable-objects.md#finding-an-objects-workflows) by its registered workflow name.
Supply both the object name and ID. This option is incompatible with `WithEnqueueClassName` and `WithEnqueueConfigName`.

#### WithEnqueueDelay

```go
func WithEnqueueDelay(delay time.Duration) EnqueueOption
```

Delay execution of the enqueued workflow by the specified duration.
The workflow is initially placed in `DELAYED` status and transitions to `ENQUEUED` after the delay expires.
The delay can later be updated via [`SetWorkflowDelay`](#setworkflowdelay).

#### WithEnqueueQueuePartitionKey

```go
func WithEnqueueQueuePartitionKey(partitionKey string) EnqueueOption
```

The partition key to enqueue under when the target queue is a [partitioned queue](../tutorials/queue-tutorial.md#partitioning-queues).
Required if and only if the queue is partitioned.
The queue's partition limits apply to each partition separately.

#### WithEnqueueShardKey

```go
func WithEnqueueShardKey(key string) EnqueueOption
```

The [shard key](../tutorials/sharding.md) the enqueued workflow lives under.
Required on a sharded system database, and an error on an unsharded one.
A workflow enqueued from inside another workflow does not inherit its parent's shard key.

#### WithEnqueuePortableWorkflow

```go
func WithEnqueuePortableWorkflow() EnqueueOption
```

Store the enqueued workflow in the [portable JSON format](../../explanations/portable-workflows.md): its input is wrapped in the [`PortableWorkflowArgs`](#portableworkflowargs) envelope as the single positional argument, and the workflow runs as a portable workflow when dequeued, as if started with [`WithPortableWorkflow`](./workflows-steps.md#withportableworkflow).
Passing a `PortableWorkflowArgs` as the input implies this option.

#### WithEnqueueAttributes

```go
func WithEnqueueAttributes(attributes map[string]any) EnqueueOption
```

Attach custom key-value [attributes](./workflows-steps.md#withworkflowattributes) to the enqueued workflow.
Attributes are recorded in the workflow status at creation, must be JSON-serializable, and can be searched with [`WithFilterAttributes`](#withfilterattributes) on Postgres.

#### WithEnqueueAuthenticatedUser

```go
func WithEnqueueAuthenticatedUser(user string) EnqueueOption
```

Associate the enqueued workflow with a user name.

#### WithEnqueueAssumedRole

```go
func WithEnqueueAssumedRole(role string) EnqueueOption
```

Set the assumed role for the enqueued workflow.

#### WithEnqueueAuthenticatedRoles

```go
func WithEnqueueAuthenticatedRoles(roles ...string) EnqueueOption
```

Set the authenticated roles for the enqueued workflow.

#### WithEnqueueTransaction

```go
func WithEnqueueTransaction(tx any) EnqueueOption
```

Enqueue the workflow on a transaction you own instead of one DBOS opens, so the enqueue commits **atomically** with your own database writes: either both are committed or both are rolled back.
`tx` must be a `pgx.Tx`, a `*sql.Tx`, or a [`Tx`](./datasources.md#the-tx-interface), and must run against your DBOS system database.

You own the transaction: `Enqueue` does not begin, commit, or roll back it, and does not retry on database errors.
The returned [`WorkflowHandle`](./workflows-steps.md#workflowhandle) is created immediately, but the workflow is not enqueued until you commit, so do not call `GetResult` on the handle until after the transaction commits.
If the enqueue fails, the transaction is left in an aborted state: roll it back rather than retrying the call on it.

This option is available from a [standalone client](./dbos-context.md#newclient) or a context outside a workflow.
It cannot be used inside a workflow, where an enqueue is checkpointed as a step, nor together with [`WithEnqueueDeduplicationPolicy`](#withenqueuededuplicationpolicy) set to `DeduplicationPolicyReturnExisting`, which retries the insert on collision and so would abort your transaction.

```go
tx, err := pool.Begin(ctx)
if err != nil {
    return err
}
defer tx.Rollback(ctx)

// Perform your own writes on tx here, in the same transaction...
_, err = tx.Exec(ctx, "INSERT INTO orders (id) VALUES ($1)", orderID)
if err != nil {
    return err
}
handle, err := dbos.Enqueue[ProcessOutput](client, "process_queue", "ProcessWorkflow", orderID,
    dbos.WithEnqueueTransaction(tx))
if err != nil {
    return err
}
// Until this commits, the workflow does not exist. If you roll back instead, it never does.
if err := tx.Commit(ctx); err != nil {
    return err
}
result, err := handle.GetResult()
```

## Workflow Communication

### GetEvent

```go
func GetEvent[R any](ctx Client, targetWorkflowID, key string, timeout time.Duration) (R, error)
```

Retrieve the latest value of an event published by the workflow identified by `targetWorkflowID` to the key `key`.
If the event does not yet exist, wait for it to be published, returning an error if the wait times out.

**Parameters:**
- **ctx**: The DBOS client or context.
- **targetWorkflowID**: The identifier of the workflow whose events to retrieve.
- **key**: The key of the event to retrieve.
- **timeout**: A timeout. If the wait times out, return an error.


### SetEvent

```go
func SetEvent[P any](ctx Context, key string, message P, opts ...SetEventOption) error
```
Create and associate with this workflow an event with key `key` and value `value`.
If the event already exists, update its value.
May only be called from within a workflow or step.
Writes from a workflow are exactly-once; writes from a step are at-least-once, attributed to the enclosing step.

**Parameters:**
- **ctx**: The DBOS context.
- **key**: The key of the event.
- **message**: The value of the event. Must be serializable.
- **opts**: Optional [SetEventOption](#withportablesetevent) functions.


### Send

```go
func Send[P any](ctx Client, destinationID string, message P, topic string, opts ...SendOption) error
```
Send a message to the workflow identified by `destinationID`.
Messages can optionally be associated with a topic.

**Parameters:**
- **ctx**: The DBOS client or context.
- **destinationID**: The workflow to which to send the message.
- **message**: The message to send. Must be serializable.
- **topic**: A topic with which to associate the message. Messages are enqueued per-topic on the receiver.
- **opts**: Optional `SendOption` functions ([`WithIdempotencyKey`](#withidempotencykey), [`WithSendToForks`](#withsendtoforks), [`WithSendTransaction`](#withsendtransaction), [`WithSendShardKey`](#withsendshardkey), [`WithPortableSend`](#withportablesend)).

#### WithSendToForks

```go
func WithSendToForks() SendOption
```

Also deliver the message to every workflow recursively [forked](#forkworkflow) from `destinationID` (forks, forks of forks, and so on) that exists at send time.
Applies to [`SendBulk`](#sendbulk) too, where it delivers each message to the forks of its destination; with this option, a batch may insert more than `dbos.MaxSendBulkMessages` messages.

```go
err := dbos.Send(ctx, destinationID, payload, "payments", dbos.WithSendToForks())
```

#### WithIdempotencyKey

```go
func WithIdempotencyKey(key string) SendOption
```

Make a `Send` deliver at most once.
The key is combined with the destination workflow ID to form the message's primary key, so retrying a `Send` with the same key (after a crash, timeout, or network failure) inserts the message only once.
Keys are scoped per destination.
Without a key, every `Send` delivers a new message.
This option is not valid on [`SendBulk`](#sendbulk): set the `IdempotencyKey` field of each [`SendMessage`](#sendmessage) instead.

```go
err := dbos.Send(ctx, destinationID, payload, "payments", dbos.WithIdempotencyKey("payment-123"))
```

#### WithSendTransaction

```go
func WithSendTransaction(tx any) SendOption
```

Send the message on a transaction you own instead of one DBOS opens, so the message commits **atomically** with your own database writes.
`tx` must be a `pgx.Tx`, a `*sql.Tx`, or a [`Tx`](./datasources.md#the-tx-interface), and must run against your DBOS system database.

You own the transaction: `Send` does not begin, commit, or roll back it, and does not retry on database errors.
The message is not visible to the destination workflow until you commit.
If the send fails, the transaction is left in an aborted state: roll it back rather than retrying the call on it.

This option is available from a [standalone client](./dbos-context.md#newclient) or a context outside a workflow.
It cannot be used inside a workflow, where a send is checkpointed as a step.
It applies to [`SendBulk`](#sendbulk) the same way, committing the whole batch with your writes.

```go
tx, err := pool.Begin(ctx)
if err != nil {
    return err
}
defer tx.Rollback(ctx)

_, err = tx.Exec(ctx, "INSERT INTO orders (id) VALUES ($1)", orderID)
if err != nil {
    return err
}
err = dbos.Send(client, workflowID, orderID, "orders", dbos.WithSendTransaction(tx))
if err != nil {
    return err
}
return tx.Commit(ctx)
```

#### WithSendShardKey

```go
func WithSendShardKey(key string) SendOption
```

The [shard key](../tutorials/sharding.md) of the destination workflow.
Required on a sharded system database, unless the destination's shard key is bound on the context with [`BindShardKey`](#bindshardkey).
This option is not valid on [`SendBulk`](#sendbulk): set the `ShardKey` field of each [`SendMessage`](#sendmessage) instead.

```go
err := dbos.Send(ctx, destinationID, payload, "payments", dbos.WithSendShardKey("tenant-a"))
```

### SendBulk

```go
func SendBulk(ctx Client, messages []SendMessage, opts ...SendOption) error
```

Send many messages in a single transaction.
Each message carries its own destination, so a batch may target many workflows.
The batch is atomic: if any message cannot be delivered (for example, its destination workflow does not exist), no message is sent.
A batch may carry at most `dbos.MaxSendBulkMessages` (10,000) messages.
On a [sharded system database](../tutorials/sharding.md), one call only sends to destinations under a single shard key.

Inside a workflow, the whole batch is checkpointed as one step, so it is delivered exactly once.

**Parameters:**
- **ctx**: The DBOS client or context.
- **messages**: The messages to send, as [`SendMessage`](#sendmessage) values. Two messages in the same call may not share an idempotency key.
- **opts**: Optional `SendOption` functions applied to the whole batch ([`WithSendToForks`](#withsendtoforks), [`WithSendTransaction`](#withsendtransaction), [`WithPortableSend`](#withportablesend)). [`WithIdempotencyKey`](#withidempotencykey) and [`WithSendShardKey`](#withsendshardkey) are per-message and are rejected here: set `SendMessage.IdempotencyKey` and `SendMessage.ShardKey` instead.

```go
err := dbos.SendBulk(ctx, []dbos.SendMessage{
    {DestinationID: orderWorkflowID, Message: "confirmed", Topic: "orders"},
    {DestinationID: inventoryWorkflowID, Message: order, Topic: "reserve", IdempotencyKey: "reserve-42"},
})
```

#### SendMessage

```go
type SendMessage struct {
    DestinationID  string // The workflow to which to send the message
    Message        any    // The message to send. Must be serializable.
    Topic          string // A topic with which to associate the message. Messages are enqueued per-topic on the receiver.
    IdempotencyKey string // If set, the message is delivered at most once per destination no matter how many times it is submitted with this key.
    ShardKey       string // The destination workflow's shard key, on a sharded system database.
}
```

One entry in a [`SendBulk`](#sendbulk) batch.
An empty `Topic` sends the message without a topic, as `Send` does.
`IdempotencyKey` behaves like [`WithIdempotencyKey`](#withidempotencykey): it is combined with `DestinationID` to form the message's primary key, so a retried batch inserts the message only once.
`ShardKey` behaves like [`WithSendShardKey`](#withsendshardkey).

### Recv

```go
func Recv[R any](ctx Context, topic string, timeout time.Duration, opts ...RecvOption) (R, error)
```

Receive and return a message sent to this workflow.
Can only be called from within a workflow.
Messages are dequeued first-in, first-out from a queue associated with the topic.
Calls to `recv` wait for the next message in the queue, returning an error if the wait times out.

**Parameters:**
- **ctx**: The DBOS context.
- **topic**: A topic queue on which to wait.
- **timeout**: A `time.Duration` to wait. If the wait times out, return an error.
- **opts**: Optional `RecvOption` functions ([`WithRecvSuspend`](#withrecvsuspend)).

#### WithRecvSuspend

```go
func WithRecvSuspend() RecvOption
```

If no message is waiting, [suspend the workflow](../tutorials/workflow-tutorial.md#suspending-workflows) instead of waiting in memory.
`Recv` then returns an error matching `dbos.ErrWorkflowSuspended`, which the workflow function must return.
The workflow's status becomes `SUSPENDED` until a message arrives on the topic or the timeout expires; it then resumes from its last completed step, where `Recv` returns the message or times out.
If a message is already waiting, `Recv` returns it without suspending.
Requires [`SuspendMode`](./configuration.md#dbos-transact-enterprise-settings), part of the DBOS Enterprise Extensions package; without it, `Recv` returns an error matching `dbos.ErrInvalidOption`.

```go
message, err := dbos.Recv[string](ctx, "approval", 7*24*time.Hour, dbos.WithRecvSuspend())
if err != nil {
    return "", err // Includes dbos.ErrWorkflowSuspended
}
```

## External Storage

[External storage](../tutorials/external-storage.md) requires the [DBOS Enterprise Extensions](./configuration.md#dbos-transact-enterprise) and `ExternalStores` on your `Config` or `ClientConfig`.
A client must connect directly to the system database.

### StoreExternalObject

```go
func StoreExternalObject[P any](ctx Client, value P, opts ...StoreExternalObjectOption) (ExternalObjectRef, error)
```

Upload a value and return a small reference. In a workflow body the upload is a durable step. Inside a step it is part of that step.
DBOS stores `[]byte` as raw bytes. Other values use the calling workflow's serialization format or the configured serializer.

| Option | Description |
| --- | --- |
| `WithExternalObjectOwner(workflowID)` | Set the owning workflow. Defaults to the current workflow and is required outside a workflow or on a standalone client. |
| `WithExternalObjectShardKey(key)` | Specify the owner's shard key on a [sharded system database](../tutorials/sharding.md). |
| `WithExternalObjectKey(key)` | Overwrite the object under this key in the owner's namespace. Defaults to a random key. |
| `WithExternalStoreID(id)` | Choose a store. Required if more than one store is configured. |
| `WithStoreCache(false)` | Skip caching the uploaded bytes for the calling workflow. |
| `WithPortableExternalObject()` | Serialize the value using [portable JSON](../../explanations/portable-workflows.md). |

### LoadExternalObject

```go
func LoadExternalObject[R any](ctx Client, ref ExternalObjectRef, opts ...LoadExternalObjectOption) (R, error)
```

Load and verify an object, then decode it as `R`. Call this inside a step or outside workflows.
Pass `WithLoadCache(false)` to avoid caching newly downloaded bytes.
See [Caching](../tutorials/external-storage.md#caching) and [Error codes](./workflows-steps.md#error-codes).

### ExternalObjectRef

```go
type ExternalObjectRef struct {
    Version       int    `json:"version"`
    Store         string `json:"store"`
    Key           string `json:"key"`
    Size          int64  `json:"size"`
    SHA256        string `json:"sha256"`
    Serialization string `json:"serialization"`
    Encoding      string `json:"encoding"`
}
```

Pass the reference unchanged to `LoadExternalObject`. It identifies the store and key and records the size in bytes, SHA-256 digest, and format needed to verify and decode the object.

### ExternalStore

```go
type ExternalStore interface {
    StoreID() string
    Put(ctx context.Context, key string, data []byte) error
    Get(ctx context.Context, key string) ([]byte, error)
    Delete(ctx context.Context, keys []string) error
}
```

To use a custom store, implement this interface and add the store to `ExternalStores`.
Keep `StoreID` stable, retry transient failures within each method, return `dbos.ErrExternalObjectMissing` for a missing key in `Get`, and ignore missing keys in `Delete`.

## Streams

Workflows can stream data to clients in real time.
Streams are durable, append-only, and ordered by offset.
See the [streaming tutorial](../tutorials/workflow-communication.md#workflow-streaming) for usage examples.

### WriteStream

```go
func WriteStream[P any](ctx Context, key string, value P, opts ...WriteStreamOption) error
```

Write a value to a durable stream.
May only be called from within a workflow or step.
Writes from a workflow are exactly-once; writes from a step are at-least-once.

**Parameters:**
- **ctx**: The DBOS context.
- **key**: The stream key. A workflow can have multiple streams, each identified by a unique key.
- **value**: The value to write. Must be serializable (json-encodable).
- **opts**: Optional [WriteStreamOption](#withportablewritestream) functions.

### CloseStream

```go
func CloseStream(ctx Context, key string) error
```

Close a durable stream.
May only be called from within a workflow (not from inside a step).
After closing, no more values can be written to the stream.
Streams are also automatically closed when the workflow terminates.

**Parameters:**
- **ctx**: The DBOS context.
- **key**: The stream key to close.

### ReadStream

```go
func ReadStream[R any](ctx Client, workflowID string, key string, opts ...ReadStreamOption) ([]R, bool, error)
```

Read all values from a durable stream.
By default, blocks until the stream is closed or the workflow becomes inactive (status is not `PENDING`, `ENQUEUED`, `DELAYED`, or `SUSPENDED`).
Pass [`WithReadStreamSnapshot`](#withreadstreamsnapshot) to instead return immediately once all currently-available values have been drained.

**Parameters:**
- **ctx**: The DBOS client or context.
- **workflowID**: The ID of the workflow whose stream to read.
- **key**: The stream key to read.
- **opts**: Optional [ReadStreamOption](#withreadstreamsnapshot) functions.

**Returns:**
- The values read from the stream.
- Whether the stream is closed.
- Any error that occurred.

### ReadStreamAsync

```go
func ReadStreamAsync[R any](ctx Client, workflowID string, key string) (<-chan StreamValue[R], error)
```

Read values from a durable stream asynchronously.
Returns immediately with a channel that receives values as they are written to the stream.
The channel is closed when the stream is closed or an error occurs.

**Parameters:**
- **ctx**: The DBOS client or context.
- **workflowID**: The ID of the workflow whose stream to read.
- **key**: The stream key to read.

**Returns:**
- A receive-only channel of [`StreamValue[R]`](#streamvalue).
- Any error that occurred during setup.

### StreamValue

```go
type StreamValue[R any] struct {
    Value  R     // The stream value (zero value if error/closed)
    Err    error // Error if one occurred (nil otherwise)
    Closed bool  // Whether the stream is closed
}
```

`StreamValue` holds a value, error, or closed status from an async stream read operation.
When reading from the channel returned by `ReadStreamAsync`, check `Err` and `Closed` before using `Value`.

## Sleep

### Sleep

```go
func Sleep(ctx Context, duration time.Duration, opts ...SleepOption) (time.Duration, error)
```

Sleep for the given duration.
May only be called from within a workflow.
This sleep is durable&mdash;it records its intended wake-up time in the database so if it is interrupted and recovers, it still wakes up at the intended time.
If the workflow's context is cancelled (e.g., its [durable timeout](../tutorials/workflow-tutorial.md#workflow-timeouts) expires), the sleep wakes immediately, returning the elapsed duration and the context's error.

**Parameters:**
- **ctx**: The DBOS context.
- **duration**: The duration to sleep.
- **opts**: Optional `SleepOption` functions ([`WithSleepSuspend`](#withsleepsuspend)).

#### WithSleepSuspend

```go
func WithSleepSuspend() SleepOption
```

[Suspend the workflow](../tutorials/workflow-tutorial.md#suspending-workflows) for the sleep instead of keeping it in memory.
`Sleep` then returns an error matching `dbos.ErrWorkflowSuspended`, which the workflow function must return.
The workflow's status becomes `SUSPENDED` until the sleep ends; it then resumes from its last completed step.
A sleep with one second or less left is not suspended and stays in memory.
Requires [`SuspendMode`](./configuration.md#dbos-transact-enterprise-settings), part of the DBOS Enterprise Extensions package; without it, `Sleep` returns an error matching `dbos.ErrInvalidOption`.

```go
if _, err := dbos.Sleep(ctx, 30*24*time.Hour, dbos.WithSleepSuspend()); err != nil {
    return "", err // Includes dbos.ErrWorkflowSuspended
}
```

## Workflow Management Methods

### RetrieveWorkflow

```go
func RetrieveWorkflow[R any](ctx Client, workflowID string) (WorkflowHandle[R], error)
```

Retrieve the [handle](./workflows-steps.md#workflowhandle) of a workflow.
The generic `RetrieveWorkflow` returns a typed handle whose `GetResult` decodes the workflow output into type `R`.

**Parameters**:
- **ctx**: The DBOS client or context.
- **workflowID**: The ID of the workflow whose handle to retrieve.

### ListWorkflows

```go
func ListWorkflows(ctx Client, opts ...ListWorkflowsOption) ([]WorkflowStatus, error)
```

Retrieve a list of [`WorkflowStatus`](#workflow-status) of all workflows matching specified criteria.

If multiple applications [share a system database](../../explanations/sharing-a-system-database.md), only workflows owned by the calling context's application (plus workflows owned by no application) are listed by default; use [`WithFilterApplicationName`](#withfilterapplicationname) to list other applications' workflows.
A [standalone client](./dbos-context.md#newclient) with no `AppName` lists every application's workflows.

**Example usage:**

```go
// List all successful workflows from the last 24 hours
workflows, err := dbos.ListWorkflows(ctx,
    dbos.WithFilterStatus(dbos.WorkflowStatusSuccess),
    dbos.WithFilterCreatedAfter(time.Now().Add(-24*time.Hour)),
    dbos.WithFilterLimit(100))
if err != nil {
    log.Fatal(err)
}

// List workflows by specific IDs without loading input/output data
workflows, err := dbos.ListWorkflows(ctx,
    dbos.WithFilterWorkflowIDs("workflow1", "workflow2"),
    dbos.WithFilterLoadInput(false),
    dbos.WithFilterLoadOutput(false))
if err != nil {
    log.Fatal(err)
}
```

#### WithFilterApplicationName

```go
func WithFilterApplicationName(applicationName ...string) ListWorkflowsOption
```

List workflows owned by these applications (workflows owned by no application are always included).

#### WithFilterAppVersion

```go
func WithFilterAppVersion(appVersion ...string) ListWorkflowsOption
```

Retrieve workflows tagged with any of these application versions.


#### WithFilterCreatedBefore

```go
func WithFilterCreatedBefore(endTime time.Time) ListWorkflowsOption
```

Retrieve workflows started before this timestamp.

#### WithFilterAttributes

```go
func WithFilterAttributes(attributes map[string]any) ListWorkflowsOption
```

Retrieve workflows whose [attributes](./workflows-steps.md#withworkflowattributes) contain all the given key-value pairs (JSONB containment).
Requires a Postgres system database; listing fails with an error on SQLite.

#### WithFilterLimit

```go
func WithFilterLimit(limit int) ListWorkflowsOption
```

Retrieve up to this many workflows.

#### WithFilterLoadInput

```go
func WithFilterLoadInput(loadInput bool) ListWorkflowsOption
```

WithFilterLoadInput controls whether to load workflow input data (default: true on a launched `Context`, false on an unlaunched context or standalone client).

#### WithFilterLoadOutput

```go
func WithFilterLoadOutput(loadOutput bool) ListWorkflowsOption
```

WithFilterLoadOutput controls whether to load workflow output data (default: true on a launched `Context`, false on an unlaunched context or standalone client).

#### WithFilterName

```go
func WithFilterName(names ...string) ListWorkflowsOption
```

Filter workflows by the specified workflow function name.

#### WithFilterObjectName

```go
func WithFilterObjectName(objectName ...string) ListWorkflowsOption
```

List workflows run on any of the specified [durable object](../tutorials/durable-objects.md) types.

#### WithFilterObjectID

```go
func WithFilterObjectID(objectID ...string) ListWorkflowsOption
```

List workflows run on any of the specified object IDs. Combine with [`WithFilterObjectName`](#withfilterobjectname) to limit the results to one type.

#### WithFilterOffset

```go
func WithFilterOffset(offset int) ListWorkflowsOption
```

Skip this many workflows from the results returned (for pagination).

#### WithFilterSortDesc

```go
func WithFilterSortDesc() ListWorkflowsOption
```

Sort the results in descending order by workflow start time (ascending is the default).

#### WithFilterCreatedAfter

```go
func WithFilterCreatedAfter(startTime time.Time) ListWorkflowsOption
```

Retrieve workflows started after this timestamp.

#### WithFilterStatus

```go
func WithFilterStatus(status ...WorkflowStatusType) ListWorkflowsOption
```

Filter workflows by [status](#workflowstatustype). Multiple statuses can be specified.

#### WithFilterUser

```go
func WithFilterUser(user ...string) ListWorkflowsOption
```

Filter workflows run by any of these authenticated users.

#### WithFilterWorkflowIDs

```go
func WithFilterWorkflowIDs(workflowIDs ...string) ListWorkflowsOption
```

Filter workflows by specific workflow IDs.

#### WithFilterWorkflowIDPrefix

```go
func WithFilterWorkflowIDPrefix(prefix ...string) ListWorkflowsOption
```

Filter workflows whose IDs start with any of the specified prefixes.
Prefixes match literally: `_` and `%` are not wildcards.

#### WithFilterQueuesOnly

```go
func WithFilterQueuesOnly() ListWorkflowsOption
```

Return only workflows that are currently in a queue (queue name is not null, status is `ENQUEUED`, `PENDING`, `DELAYED`, or `SUSPENDED`).

#### WithFilterQueueName

```go
func WithFilterQueueName(queueName ...string) ListWorkflowsOption
```

Filter workflows enqueued on any of these queues.

#### WithFilterExecutorIDs

```go
func WithFilterExecutorIDs(executorIDs ...string) ListWorkflowsOption
```

Filter workflows by the executor IDs that ran them.

#### WithFilterForkedFrom

```go
func WithFilterForkedFrom(forkedFrom ...string) ListWorkflowsOption
```

Filter workflows forked from any of these workflow IDs.

#### WithFilterParentWorkflowID

```go
func WithFilterParentWorkflowID(parentWorkflowID ...string) ListWorkflowsOption
```

Filter child workflows spawned by any of these parent workflow IDs.

#### WithFilterDeduplicationID

```go
func WithFilterDeduplicationID(deduplicationID ...string) ListWorkflowsOption
```

Filter workflows by their queue deduplication IDs.

#### WithFilterCompletedAfter

```go
func WithFilterCompletedAfter(completedAfter time.Time) ListWorkflowsOption
```

Retrieve workflows that reached a terminal state (`SUCCESS`, `ERROR`, or `CANCELLED`) at or after this timestamp.

#### WithFilterCompletedBefore

```go
func WithFilterCompletedBefore(completedBefore time.Time) ListWorkflowsOption
```

Retrieve workflows that reached a terminal state (`SUCCESS`, `ERROR`, or `CANCELLED`) at or before this timestamp.

#### WithFilterDequeuedAfter

```go
func WithFilterDequeuedAfter(dequeuedAfter time.Time) ListWorkflowsOption
```

Retrieve workflows that started executing at or after this timestamp.

#### WithFilterDequeuedBefore

```go
func WithFilterDequeuedBefore(dequeuedBefore time.Time) ListWorkflowsOption
```

Retrieve workflows that started executing at or before this timestamp.

#### WithFilterWasForkedFrom

```go
func WithFilterWasForkedFrom(wasForkedFrom bool) ListWorkflowsOption
```

Filter workflows by whether they have been forked from (true) or not (false).

#### WithFilterIsFork

```go
func WithFilterIsFork(isFork bool) ListWorkflowsOption
```

Filter workflows by whether they are themselves a [fork](#forkworkflow) of another workflow (true) or not (false).

#### WithFilterHasParent

```go
func WithFilterHasParent(hasParent bool) ListWorkflowsOption
```

Filter workflows by whether they have a parent workflow (true) or not (false).

#### WithFilterIsDebounced

```go
func WithFilterIsDebounced(isDebounced bool) ListWorkflowsOption
```

Filter workflows by whether they are pending [debounced](./queues.md#debouncer) invocations (true) or not (false).

#### WithFilterScheduleName

```go
func WithFilterScheduleName(scheduleName ...string) ListWorkflowsOption
```

Filter workflows by the name(s) of the [schedule](#workflow-schedules) that enqueued them.
Only workflows enqueued by a named schedule match.

#### WithFilterShardKeys

```go
func WithFilterShardKeys(shardKeys ...string) ListWorkflowsOption
```

Filter workflows living under any of these [shard keys](../tutorials/sharding.md).
Requires a sharded system database.

#### WithFilterParentShardKeys

```go
func WithFilterParentShardKeys(shardKeys ...string) ListWorkflowsOption
```

Filter workflows whose parent workflow lives under any of these [shard keys](../tutorials/sharding.md).
Requires a sharded system database.

### GetWorkflowSteps

```go
func GetWorkflowSteps(ctx Client, workflowID string, opts ...GetWorkflowStepsOption) ([]StepInfo, error)
```

GetWorkflowSteps retrieves the execution steps of a workflow.
This is a list of `StepInfo` objects, with the following structure:

```go
type StepInfo struct {
    StepID          int       // The sequential ID of the step within the workflow
    StepName        string    // The name of the step function
    Output          any       // The output returned by the step (if any)
    Error           error     // The error returned by the step (if any)
    ChildWorkflowID string    // If the step starts or retrieves the result of a workflow, its ID
    ChildShardKey   string    // That child workflow's shard key; empty on an unsharded system database
    StartedAt       time.Time // When the step execution started
    CompletedAt     time.Time // When the step execution completed
}
```

**Parameters:**
- **ctx**: The DBOS client or context.
- **workflowID**: The ID of the workflow whose steps to retrieve.
- **opts**: Optional configuration, documented below.

#### WithStepsLoadOutput

```go
func WithStepsLoadOutput(loadOutput bool) GetWorkflowStepsOption
```

Control whether to load step output data.
When unset, output is loaded only if the DBOS context has been launched.

#### WithStepsLimit

```go
func WithStepsLimit(limit int) GetWorkflowStepsOption
```

Limit the number of steps returned, ordered by step ID ascending.

#### WithStepsOffset

```go
func WithStepsOffset(offset int) GetWorkflowStepsOption
```

Skip the given number of steps before returning results. Combine with `WithStepsLimit` to paginate through a workflow's steps.

### GetWorkflowAggregates

```go
func GetWorkflowAggregates(ctx Client, input GetWorkflowAggregatesInput) ([]WorkflowAggregateRow, error)
```

Return aggregates of workflows grouped by one or more columns and/or by `created_at` time bucket.
At least one `GroupBy*` flag must be set, or `TimeBucketSize` must be greater than zero.
At least one `Select*` flag must be set.
Filter fields narrow which workflows are aggregated before grouping.

```go
type GetWorkflowAggregatesInput struct {
    GroupByStatus             bool
    GroupByName               bool
    GroupByQueueName          bool
    GroupByExecutorID         bool
    GroupByApplicationVersion bool
    GroupByApplicationName    bool
    GroupByObjectName         bool

    // Select* flags choose which aggregates to compute. At least one must be true.
    SelectCount             bool
    SelectMinCreatedAt      bool
    SelectMaxQueueWaitMs    bool
    SelectMaxTotalLatencyMs bool

    // When non-zero, groups results by created_at time bucket of this size.
    TimeBucketSize time.Duration

    // Filters
    Status             []WorkflowStatusType
    StartTime          time.Time
    EndTime            time.Time
    CompletedAfter     time.Time
    CompletedBefore    time.Time
    DequeuedAfter      time.Time
    DequeuedBefore     time.Time
    Name               []string
    ApplicationVersion []string
    ExecutorID         []string
    QueueName          []string
    WorkflowIDPrefix   []string
    WorkflowIDs        []string
    AuthenticatedUser  []string
    ForkedFrom         []string
    ParentWorkflowID   []string
    ApplicationName    []string
    ObjectName         []string
    ObjectID           []string
    WasForkedFrom      *bool
    IsFork             *bool
    HasParent          *bool
    Attributes         map[string]any
}
```

The result is one [`WorkflowAggregateRow`](#workflowaggregaterow) per non-empty group.
The `Group` map contains an entry per enabled grouping column (`"status"`, `"name"`, `"queue_name"`, `"executor_id"`, `"application_version"`, `"application_name"`, `"object_name"`, `"time_bucket"`).
Use `ObjectName` and `ObjectID` to filter by [durable object](../tutorials/durable-objects.md) type and instance. `GroupByObjectName` groups by type.
Like [`ListWorkflows`](#listworkflows), when the `ApplicationName` filter is unset, only workflows owned by the calling context's application (plus workflows owned by no application) are aggregated.
`Count`, `MinCreatedAt`, `MaxQueueWaitMs`, and `MaxTotalLatencyMs` are populated only for the corresponding enabled `Select*` flag.

**Parameters:**
- **ctx**: The DBOS client or context.
- **input**: A `GetWorkflowAggregatesInput` describing the grouping columns, aggregates, time bucket, and filters.

**Example:**

```go
rows, err := dbos.GetWorkflowAggregates(ctx, dbos.GetWorkflowAggregatesInput{
    GroupByStatus: true,
    SelectCount:   true,
    StartTime:     time.Now().Add(-24 * time.Hour),
})
if err != nil {
    log.Fatal(err)
}
for _, r := range rows {
    fmt.Printf("status=%s count=%d\n", *r.Group["status"], *r.Count)
}
```

#### WorkflowAggregateRow

```go
type WorkflowAggregateRow struct {
    Group             map[string]*string // One entry per enabled grouping column; nil values represent NULL
    Count             *int64             // Number of workflows in this group (nil if SelectCount is false)
    MinCreatedAt      *int64             // Earliest created_at in this group, as an epoch-ms timestamp (nil if SelectMinCreatedAt is false)
    MaxQueueWaitMs    *int64             // Max time workflows in this group spent enqueued, in milliseconds (nil if SelectMaxQueueWaitMs is false)
    MaxTotalLatencyMs *int64             // Max total latency in this group, in milliseconds (nil if SelectMaxTotalLatencyMs is false)
}
```

### GetStepAggregates

```go
func GetStepAggregates(ctx Client, input GetStepAggregatesInput) ([]StepAggregateRow, error)
```

Return aggregate counts and/or max durations of steps grouped by function name and/or status, optionally bucketed by `completed_at` time.
At least one `GroupBy*` flag must be set, or `TimeBucketSize` must be greater than zero.
At least one `Select*` flag must be set.
Step status is derived from the step's recorded outcome: steps with no recorded error are `SUCCESS`, otherwise `ERROR`.

```go
type GetStepAggregatesInput struct {
    GroupByFunctionName bool
    GroupByStatus       bool

    SelectCount         bool
    SelectMaxDurationMs bool

    // When non-zero, groups results by completed_at time bucket of this size.
    TimeBucketSize time.Duration

    // Filters
    Status           []string
    FunctionName     []string
    WorkflowIDPrefix []string
    CompletedAfter   time.Time
    CompletedBefore  time.Time
    ApplicationName  []string
}
```

The result is one [`StepAggregateRow`](#stepaggregaterow) per non-empty group.
The `Group` map contains an entry per enabled grouping column (`"function_name"`, `"status"`, `"time_bucket"`).
Like [`ListWorkflows`](#listworkflows), when the `ApplicationName` filter is unset, only steps owned by the calling context's application (plus steps owned by no application) are aggregated.
`Count` and `MaxDurationMs` are populated only for the corresponding enabled `Select*` flag.

**Parameters:**
- **ctx**: The DBOS client or context.
- **input**: A `GetStepAggregatesInput` describing the grouping columns, aggregates, time bucket, and filters.

**Example:**

```go
rows, err := dbos.GetStepAggregates(ctx, dbos.GetStepAggregatesInput{
    GroupByFunctionName: true,
    SelectCount:         true,
    SelectMaxDurationMs: true,
    CompletedAfter:      time.Now().Add(-24 * time.Hour),
})
if err != nil {
    log.Fatal(err)
}
for _, r := range rows {
    fmt.Printf("step=%s count=%d max_duration_ms=%d\n", *r.Group["function_name"], *r.Count, *r.MaxDurationMs)
}
```

#### StepAggregateRow

```go
type StepAggregateRow struct {
    Group         map[string]*string // One entry per enabled grouping column; nil values represent NULL
    Count         *int64             // Number of steps in this group (nil if SelectCount is false)
    MaxDurationMs *int64             // Max step duration in this group (nil if SelectMaxDurationMs is false)
}
```

### CancelWorkflow

```go
func CancelWorkflow(ctx Client, workflowID string, opts ...CancelWorkflowOption) error
```

Cancel a workflow. This sets its status to `CANCELLED` and removes it from its queue (if it is enqueued).
A running execution is not interrupted mid-step: it stops at the start of its next durable operation (step, sleep, `Send`/`Recv`, child workflow, …), which returns an error matching `dbos.ErrWorkflowCancelled`.

You can also cancel a running workflow directly by cancelling its context: start it under [`WithCancel`](./dbos-context.md#withcancel) (or [`WithTimeout`](./dbos-context.md#withtimeout)) and call the returned cancel function.
Calling this cancel function will trigger a durable cancel and enable cooperative cancellation: an executing step receives the cancellation through its `context.Context` and can select on `ctx.Done()` to return early instead of running to completion.

See [cancellation behavior](../tutorials/workflow-management.md#cancelling-workflows) for how cancellation interacts with executing steps, durable sleeps, and awaiting workflows.

**Parameters:**
- **ctx**: The DBOS client or context.
- **workflowID**: The ID of the workflow to cancel.
- **opts**: Optional configuration, documented below.

#### WithCancelChildren

```go
func WithCancelChildren() CancelWorkflowOption
```

Also cancel all the workflow's child workflows, recursively.

```go
err := dbos.CancelWorkflow(ctx, workflowID, dbos.WithCancelChildren())
```

### CancelWorkflows

```go
func CancelWorkflows(ctx Client, workflowIDs []string, opts ...CancelWorkflowOption) error
```

Cancel multiple workflows in a single database round-trip.
Each workflow that exists and is not already in a terminal state (`SUCCESS`, `ERROR`, `CANCELLED`) is moved to `CANCELLED` and removed from its queue.
Unlike [`CancelWorkflow`](#cancelworkflow), this function does not return an error when some IDs are missing.
On a [sharded system database](../tutorials/sharding.md), one call only acts on workflows under a single shard key.

Accepts the same options as [`CancelWorkflow`](#cancelworkflow) (e.g., [`WithCancelChildren`](#withcancelchildren)).

**Parameters:**
- **ctx**: The DBOS client or context.
- **workflowIDs**: The IDs of the workflows to cancel.
- **opts**: Optional configuration.

### RecoverWorkflows

```go
func RecoverWorkflows[R any](ctx Context, executorIDs []string) ([]WorkflowHandle[R], error)
```

Re-enqueue the specified executors' `PENDING` workflows across all application versions and return handles to the workflows recovered.
Use this when you know an executor has stopped and need to [recover its workflows](../tutorials/workflow-management.md#recovering-workflows).
Call it on a launched `Context` outside workflows and steps.

```go
handles, err := dbos.RecoverWorkflows[any](ctx, []string{"worker-1", "worker-2"})
```

### ResumeWorkflow

```go
func ResumeWorkflow[R any](ctx Client, workflowID string, opts ...ResumeWorkflowOption) (WorkflowHandle[R], error)
```

Resume a workflow from its last completed step, for example after cancellation or exceeding its maximum recovery attempts.
DBOS re-enqueues the workflow on its original queue with its original partition key. If it had no queue, DBOS uses the internal queue.
Resuming a workflow with status `SUCCESS` or `ERROR` has no effect.

**Parameters:**
- **ctx**: The DBOS client or context.
- **workflowID**: The ID of the workflow to resume.
- **opts**: Optional configuration, documented below.

#### WithResumeQueue

```go
func WithResumeQueue(queueName string) ResumeWorkflowOption
```

Override the original queue. To bypass it, pass `dbos.WithResumeQueue("_dbos_internal_queue")`.

#### WithResumeQueuePartitionKey

```go
func WithResumeQueuePartitionKey(partitionKey string) ResumeWorkflowOption
```

Override the original partition key. You can set this independently of [`WithResumeQueue`](#withresumequeue).

### ResumeWorkflows

```go
func ResumeWorkflows[R any](ctx Client, workflowIDs []string, opts ...ResumeWorkflowOption) ([]WorkflowHandle[R], error)
```

Resume multiple workflows in a single database round-trip.
DBOS skips missing workflows and workflows with status `SUCCESS` or `ERROR`. It re-enqueues the rest, including cancelled workflows.
Unlike [`ResumeWorkflow`](#resumeworkflow), this function does not return an error when some IDs are missing.
On a [sharded system database](../tutorials/sharding.md), one call only acts on workflows under a single shard key.

Each workflow keeps its own queue and partition key unless you override them with [`WithResumeQueue`](#withresumequeue) or [`WithResumeQueuePartitionKey`](#withresumequeuepartitionkey).

**Parameters:**
- **ctx**: The DBOS client or context.
- **workflowIDs**: The IDs of the workflows to resume.
- **opts**: Optional configuration.

### RewindWorkflow

```go
func RewindWorkflow[R any](ctx Client, workflowID string, opts ...RewindWorkflowOption) (WorkflowHandle[R], error)
```

Rewind a workflow to a specific step and run it again from that step, keeping its workflow ID.
DBOS discards the workflow's recorded steps with IDs greater than or equal to the start step, then re-enqueues the workflow so it re-executes from that step.
Steps with a lower ID are not re-executed; their recorded outputs are replayed.
The start step must match the `StepID` of a step returned by [`GetWorkflowSteps`](#getworkflowsteps).
If no start step is provided, the workflow's entire history is discarded and it re-executes from the beginning with its original input.

Unlike [`ForkWorkflow`](#forkworkflow), which creates a new workflow with a new ID, rewind replays the workflow in place.
Other workflows and clients can keep sending messages to, reading events from, and reading streams from the same workflow ID, and its child workflows keep the same IDs.
A child workflow that already succeeded is adopted by the replaying parent rather than re-run, so repairing one failed child and rewinding its parent recovers the whole tree without touching the children that worked.

Only a workflow in a terminal state (`SUCCESS`, `ERROR`, `CANCELLED`, or `MAX_RECOVERY_ATTEMPTS_EXCEEDED`) can be rewound.
To rewind a workflow that is still running, [cancel](#cancelworkflow) it first.

Rewinding a workflow:
- Clears its recorded output or error.
- Discards events it set at or after the start step, restoring each such event to the last value it set before the start step (or removing it if there is none).
- Deletes messages it consumed at or after the start step, as well as any unconsumed messages, including ones sent before the rewind. Send a message only once the rewind has returned for the replay to receive it.
- Drops the checkpoints held in [datasources](./datasources.md) along with the steps that wrote them, so the replay re-runs those transactions. A `Context` created with `NewContext` knows every datasource registered on it with `NewDataSource`; a [standalone client](./dbos-context.md#newclient) must list them with [`WithRewindDataSources`](#withrewinddatasources).
- Does not modify streamed values. Streams are append-only; new values are appended after the existing ones. However, it does "un-close" any stream closed at or after the start step.
- Does not modify child workflows, even those started after the start step. To re-run a child, delete it or rewind it separately before rewinding the parent.

**Parameters:**
- **ctx**: The DBOS client or context.
- **workflowID**: The ID of the workflow to rewind.
- **opts**: Optional configuration, documented below.

```go
// Repair a failed child, then rewind the parent onto it.
_, err := dbos.RewindWorkflow[string](ctx, childID)
...
handle, err := dbos.RewindWorkflow[int](ctx, parentID, dbos.WithRewindStartStep(3))
result, err := handle.GetResult()
```

#### WithRewindStartStep

```go
func WithRewindStartStep(startStep uint) RewindWorkflowOption
```

The step to rewind to. Steps with IDs greater than or equal to this value are discarded and re-executed. Defaults to `0`, the first step.

#### WithRewindApplicationVersion

```go
func WithRewindApplicationVersion(applicationVersion string) RewindWorkflowOption
```

The [application version](../tutorials/upgrading-workflows.md) on which the rewound workflow runs.
Useful for "patching" a workflow that failed due to a bug in a previous application version, or for bringing back a workflow stranded on a retired version.
Defaults to the workflow's current version.

#### WithRewindQueue

```go
func WithRewindQueue(queueName string) RewindWorkflowOption
```

The queue on which to enqueue the rewound workflow. Defaults to an internal queue, which dequeues it immediately.

#### WithRewindQueuePartitionKey

```go
func WithRewindQueuePartitionKey(partitionKey string) RewindWorkflowOption
```

The partition key to enqueue the rewound workflow under, if `WithRewindQueue` names a [partitioned queue](../tutorials/queue-tutorial.md#partitioning-queues).

#### WithRewindDataSources

```go
func WithRewindDataSources(dataSources ...*DataSource) RewindWorkflowOption
```

The [datasources](./datasources.md) whose transaction checkpoints the rewind drops along with the steps that wrote them.
A `Context` created with `NewContext` already knows every datasource registered on it and drops their checkpoints without this option.
A [standalone client](./dbos-context.md#newclient) has no such registry: a rewind issued from a client leaves datasource checkpoints in place, so rewound transactions are not re-executed, unless the datasources are listed here.

### ForkWorkflow

```go
func ForkWorkflow[R any](ctx Client, input ForkWorkflowInput) (WorkflowHandle[R], error)
```

Start a new execution of a workflow from a specific step. The input step ID (`startStep`) must match the step number of the step returned by workflow introspection. The specified `startStep` is the step from which the new workflow will start, so any steps whose ID is less than `startStep` will not be re-executed.

**Parameters:**
- **ctx**: The DBOS client or context.
- **input**: A `ForkWorkflowInput` struct where `OriginalWorkflowID` is mandatory.

```go
type ForkWorkflowInput struct {
    OriginalWorkflowID  string            // Required: The UUID of the original workflow to fork from
    ForkedWorkflowID    string            // Optional: Custom workflow ID for the forked workflow (auto-generated if empty)
    StartStep           uint              // Optional: Step to start the forked workflow from (default: 0)
    ApplicationVersion  string            // Optional: Application version for the forked workflow (inherits from original if empty)
    QueueName           string            // Optional: Override the original queue
    QueuePartitionKey   string            // Optional: Override the original partition key
    Timeout             time.Duration     // Optional: Maximum execution time for the forked workflow (default: no timeout)
    ReplacementChildren map[string]string // Optional: Maps original child workflow IDs to replacement child workflow IDs
}
```

On a [sharded system database](../tutorials/sharding.md), the forked workflow lives under its original's shard key.

The fork inherits the original workflow's queue, partition key, and priority. If the original had no queue, DBOS uses the internal queue.
You can override `QueueName` and `QueuePartitionKey` independently.

If `Timeout` is set, the forked workflow is cancelled if it runs longer than that duration; the clock starts when the fork begins executing (when it is dequeued, if enqueued).
The original workflow's timeout is not inherited.

If `ReplacementChildren` is set, it maps original child workflow IDs to replacement child workflow IDs.
When the forked workflow encounters a copied step that started a child workflow matching an original ID, it substitutes the replacement ID instead.
This is useful when you need to fork a parent workflow that depends on the results of child workflows that have also been forked:

```go
// Fork the child first, then fork the parent so its checkpoints point at the new child.
childHandle, err := dbos.ForkWorkflow[ChildResult](ctx, dbos.ForkWorkflowInput{
    OriginalWorkflowID: "old-child-id",
    ForkedWorkflowID:   "new-child-id",
    StartStep:          2,
})
parentHandle, err := dbos.ForkWorkflow[ParentResult](ctx, dbos.ForkWorkflowInput{
    OriginalWorkflowID:  "parent-workflow-id",
    StartStep:           6,
    ReplacementChildren: map[string]string{"old-child-id": "new-child-id"},
})
```

### ForkWorkflows

```go
func ForkWorkflows[R any](ctx Client, input ForkWorkflowsInput) ([]WorkflowHandle[R], error)
```

Fork a batch of workflows in a single database round-trip.
Each forked workflow gets a new UUID (unless a custom `ForkedWorkflowID` is provided) and executes from its specified `StartStep`, reusing the operation outputs of steps `0` to `StartStep-1` copied from the original workflow.
The returned handles are in the same order as `input.Workflows`.
On a [sharded system database](../tutorials/sharding.md), one call only forks workflows under a single shard key.

**Parameters:**
- **ctx**: The DBOS client or context.
- **input**: A `ForkWorkflowsInput` struct where `Workflows` is mandatory.

```go
type ForkWorkflowsInput struct {
    Workflows           []ForkWorkflowSpec // Required: The workflows to fork
    ApplicationVersion  string             // Optional: Application version for the forked workflows (inherits from originals if empty)
    QueueName           string             // Optional: Override each original's queue
    QueuePartitionKey   string             // Optional: Override each original's partition key
    Timeout             time.Duration      // Optional: Maximum execution time for each forked workflow (default: no timeout)
    ReplacementChildren map[string]string  // Optional: Maps original child workflow IDs to replacement child workflow IDs
}

type ForkWorkflowSpec struct {
    OriginalWorkflowID string // Required: The UUID of the original workflow to fork from
    ForkedWorkflowID   string // Optional: Custom workflow ID for the forked workflow (auto-generated if empty)
    StartStep          uint   // Optional: Step to start the forked workflow from (default: 0)
}
```

The `ApplicationVersion`, `QueueName`, `QueuePartitionKey`, `Timeout`, and `ReplacementChildren` settings apply to every forked workflow in the batch; they have the same meaning as in [`ForkWorkflow`](#forkworkflow).

**Example:**

```go
handles, err := dbos.ForkWorkflows[any](ctx, dbos.ForkWorkflowsInput{
    Workflows: []dbos.ForkWorkflowSpec{
        {OriginalWorkflowID: "wf-1", StartStep: 2},
        {OriginalWorkflowID: "wf-2"},
    },
    QueueName: "fork_queue",
})
```

### SetWorkflowDelay

```go
func SetWorkflowDelay(ctx Client, workflowID string, opts ...SetWorkflowDelayOption) error
```

Set or update the delay on a [`DELAYED`](#workflowstatustype) workflow.
Provide exactly one of [`WithDelayDuration`](#withdelayduration) (relative) or [`WithDelayUntil`](#withdelayuntil) (absolute).
Only affects workflows currently in the `DELAYED` status.

**Parameters:**
- **ctx**: The DBOS client or context.
- **workflowID**: The ID of the workflow whose delay to update.
- **opts**: Exactly one of `WithDelayDuration` or `WithDelayUntil`.

**Example:**

```go
// Shorten the delay to 10 seconds from now
err := dbos.SetWorkflowDelay(ctx, workflowID, dbos.WithDelayDuration(10*time.Second))

// Or set an absolute deadline
err = dbos.SetWorkflowDelay(ctx, workflowID, dbos.WithDelayUntil(time.Now().Add(time.Hour)))
```

#### WithDelayDuration

```go
func WithDelayDuration(d time.Duration) SetWorkflowDelayOption
```

Set a relative delay measured from now.

#### WithDelayUntil

```go
func WithDelayUntil(t time.Time) SetWorkflowDelayOption
```

Set an absolute time until which the workflow should remain delayed.

### SetWorkflowAttributes

```go
func SetWorkflowAttributes(ctx Client, workflowID string, attributes map[string]any, opts ...SetWorkflowAttributesOption) error
```

Replace the custom [attributes](./workflows-steps.md#withworkflowattributes) attached to an existing workflow.
Pass a `nil` or empty attributes map to clear all attributes.
Attributes must be JSON-serializable.
Returns an error if the workflow does not exist.
Inside a workflow, the update is recorded as a step, so recovery runs it once.

**Example:**

```go
err := dbos.SetWorkflowAttributes(ctx, "my-workflow-id", map[string]any{"customer": "acme"})
```

#### WithMergeAttributes

```go
func WithMergeAttributes() SetWorkflowAttributesOption
```

Shallow-merge the given top-level keys into the workflow's existing attributes instead of replacing them.
Keys absent from the map are kept; a matching key is overwritten, including when its value is a nested object; a `nil` value is stored as JSON `null`.
Merging a `nil` map is an error, and merging an empty map leaves the existing attributes unchanged.

```go
err := dbos.SetWorkflowAttributes(ctx, "my-workflow-id", map[string]any{"tier": 2}, dbos.WithMergeAttributes())
```

### DeleteWorkflow

```go
func DeleteWorkflow(ctx Client, workflowID string, opts ...DeleteWorkflowOption) error
```

Permanently delete a workflow and its associated data, just like calling [`DeleteWorkflows`](#deleteworkflows) with one ID.
Pass [`WithDeleteChildren`](#withdeletechildren) to recursively delete its child workflows.
Deleting a workflow doesn't delete [durable object state](../tutorials/durable-objects.md#durable-object-state). [External objects](../tutorials/external-storage.md#object-lifetime) are cleaned up separately.

### DeleteWorkflows

```go
func DeleteWorkflows(ctx Client, workflowIDs []string, opts ...DeleteWorkflowOption) error
```

Permanently delete one or more workflows and all their associated data (status, step outputs, events, messages, and streams) from the system database, regardless of their current status, including active (`PENDING`, `ENQUEUED`, `DELAYED`, `SUSPENDED`) workflows.
On a [sharded system database](../tutorials/sharding.md), one call only deletes workflows under a single shard key.

:::warning
This operation is irreversible.
:::

**Parameters:**
- **ctx**: The DBOS client or context.
- **workflowIDs**: The IDs of the workflows to delete.
- **opts**: Optional configuration, documented below.

#### WithDeleteChildren

```go
func WithDeleteChildren() DeleteWorkflowOption
```

Also delete all child workflows, recursively.

```go
err := dbos.DeleteWorkflows(ctx, []string{"wf-1", "wf-2"}, dbos.WithDeleteChildren())
```

### Workflow Status

Some workflow introspection and management methods return a `WorkflowStatus`.
This object has the following definition:

```go
type WorkflowStatus struct {
    ID                 string             `json:"workflow_uuid"`        // Unique identifier for the workflow
    Status             WorkflowStatusType `json:"status"`               // Current execution status
    Name               string             `json:"name"`                 // Function name of the workflow
    AuthenticatedUser  string             `json:"authenticated_user"`   // User who initiated the workflow (if applicable)
    AssumedRole        string             `json:"assumed_role"`         // Role assumed during execution (if applicable)
    AuthenticatedRoles []string           `json:"authenticated_roles"`  // Roles available to the user (if applicable)
    Output             any                `json:"output"`               // Workflow output (available after completion)
    Error              error              `json:"error"`                // Error information (if status is ERROR)
    ExecutorID         string             `json:"executor_id"`          // ID of the executor running this workflow
    CreatedAt          time.Time          `json:"created_at"`           // When the workflow was created
    UpdatedAt          time.Time          `json:"updated_at"`           // When the workflow status was last updated
    ApplicationVersion string             `json:"application_version"`  // Version of the application that created this workflow
    ApplicationID      string             `json:"application_id"`       // Application identifier
    ApplicationName    string             `json:"application_name"`     // Owning application; empty if the workflow is owned by no application
    Attempts           int                `json:"attempts"`             // Number of execution attempts
    QueueName          string             `json:"queue_name"`           // Queue name (if workflow was enqueued)
    Timeout            time.Duration      `json:"-"`                    // Workflow timeout duration; rendered as timeout_ms (integer milliseconds) in JSON
    Deadline           time.Time          `json:"deadline"`             // Absolute deadline for workflow completion
    StartedAt          time.Time          `json:"started_at"`           // When the workflow execution actually started
    CompletedAt        time.Time          `json:"completed_at"`         // When the workflow reached a terminal state (SUCCESS, ERROR, or CANCELLED)
    ForkedFrom         string             `json:"forked_from"`          // ID of the original workflow if this is a fork
    WasForkedFrom      bool               `json:"was_forked_from"`      // Whether this workflow has been forked from
    ParentWorkflowID   string             `json:"parent_workflow_id"`   // ID of the parent workflow if this is a child
    DeduplicationID    string             `json:"deduplication_id"`     // Queue deduplication identifier (if applicable)
    Input              any                `json:"input"`                // Input parameters passed to the workflow
    Priority           int                `json:"priority"`             // Execution priority (lower numbers have higher priority)
    QueuePartitionKey  string             `json:"queue_partition_key"`  // Queue partition key for partitioned queues
    ObjectName         string             `json:"object_name,omitempty"` // Durable object type, if any
    ObjectID           string             `json:"object_id,omitempty"`   // Durable object instance ID
    ClassName          string             `json:"class_name"`           // Class/namespace name for cross-language dispatch
    ConfigName         *string            `json:"config_name"`          // Instance/config name for cross-language dispatch
    Serialization      string             `json:"serialization"`        // Serialization format used for inputs/outputs (e.g., "portable_json")
    DelayUntil         time.Time          `json:"delay_until"`          // Time before which a DELAYED workflow should not be dequeued
    Attributes         map[string]any     `json:"attributes"`           // Custom key-value attributes attached to the workflow
    ScheduleName       string             `json:"schedule_name"`        // Name of the schedule that enqueued this workflow (if any)
    DebounceDeadline   time.Time          `json:"debounce_deadline"`    // Absolute cap beyond which debounce calls may not extend the delay
    IsDebounced        bool               `json:"is_debounced"`         // Whether this workflow was created by a debouncer
    ShardKey           string             `json:"shard_key"`            // Shard key the workflow lives under; empty on an unsharded system database
    ParentShardKey     string             `json:"parent_shard_key"`     // Shard key of the parent workflow, if any; empty on an unsharded system database
}
```

#### WorkflowStatusType

The `WorkflowStatusType` represents the execution status of a workflow:

```go
type WorkflowStatusType string

const (
    WorkflowStatusPending                     WorkflowStatusType = "PENDING"                        // Workflow is running or ready to run
    WorkflowStatusEnqueued                    WorkflowStatusType = "ENQUEUED"                       // Workflow is queued and waiting for execution
    WorkflowStatusDelayed                     WorkflowStatusType = "DELAYED"                        // Workflow is delayed and will transition to ENQUEUED after the delay expires
    WorkflowStatusSuspended                   WorkflowStatusType = "SUSPENDED"                      // Workflow is suspended by Recv, Sleep, or GetResult
    WorkflowStatusSuccess                     WorkflowStatusType = "SUCCESS"                        // Workflow completed successfully
    WorkflowStatusError                       WorkflowStatusType = "ERROR"                          // Workflow completed with an error
    WorkflowStatusCancelled                   WorkflowStatusType = "CANCELLED"                      // Workflow was cancelled (manually or due to timeout)
    WorkflowStatusMaxRecoveryAttemptsExceeded WorkflowStatusType = "MAX_RECOVERY_ATTEMPTS_EXCEEDED" // Workflow exceeded maximum retry attempts
)
```

## Workflow Schedules

DBOS lets you schedule workflows to run on a cron expression.
Schedules are stored in the database and can be created, paused, resumed, and deleted at runtime.
See the [scheduled workflows tutorial](../tutorials/scheduled-workflows.md) for an overview.

Scheduled workflows must accept a [`ScheduledWorkflowInput`](#scheduledworkflowinput) as their input parameter.

### ScheduledWorkflowInput

```go
type ScheduledWorkflowInput struct {
    ScheduledTime time.Time       // The cron tick time
    Context       json.RawMessage // The user-defined context attached to the schedule, as raw JSON (nil if none)
}
```

The input type of a scheduled workflow function. `Context` carries the value set as [`ScheduleSpec.Context`](#schedulespec) when the schedule was created, as raw JSON; decode it with [`DecodeScheduleContext`](#decodeschedulecontext).

### DecodeScheduleContext

```go
func DecodeScheduleContext[T any](input ScheduledWorkflowInput) (T, error)
```

Decode the schedule's user-defined context carried by a `ScheduledWorkflowInput` into `T` — typically the same type that was set as `ScheduleSpec.Context` when the schedule was created.
Returns the zero value of `T` if the schedule has no context.

```go
type ReportConfig struct {
    Region    string `json:"region"`
    BatchSize int    `json:"batch_size"`
}

func reportWorkflow(ctx dbos.Context, input dbos.ScheduledWorkflowInput) (any, error) {
    cfg, err := dbos.DecodeScheduleContext[ReportConfig](input)
    // ...
}
```

### WorkflowSchedule

```go
type WorkflowSchedule struct {
    ScheduleID        string          // Unique ID assigned to this schedule revision
    ScheduleName      string          // User-supplied unique name
    WorkflowName      string          // Fully-qualified or custom name of the workflow
    ObjectName        string          // Durable object type, if any
    ObjectID          string          // Durable object instance ID
    QueuePartitionKey string          // Partition for scheduled runs
    WorkflowClassName string          // Class/namespace (used for cross-language dispatch)
    Schedule          string          // Cron expression
    Status            ScheduleStatus  // ACTIVE or PAUSED
    Context           json.RawMessage // User-defined context attached to the schedule, as raw JSON
    LastFiredAt       *time.Time      // Last time the schedule fired (nil if never)
    AutomaticBackfill bool            // Whether to backfill missed ticks on application start
    CronTimezone      string          // IANA timezone name (empty for UTC)
    QueueName         string          // Queue on which scheduled workflows are enqueued
    ApplicationName   string          // Owning application; empty if the schedule is owned by no application
    ShardKey          string          // Shard key the schedule's workflows run under; empty on an unsharded system database
}
```

#### ScheduleStatus

```go
type ScheduleStatus string

const (
    ScheduleStatusActive ScheduleStatus = "ACTIVE" // Schedule is firing
    ScheduleStatusPaused ScheduleStatus = "PAUSED" // Schedule is paused
)
```

### ScheduleSpec

Schedules are described by a `ScheduleSpec`:

```go
type ScheduleSpec struct {
    ScheduleName      string // Required: unique name of the schedule
    Schedule          string // Required: cron expression driving the schedule
    WorkflowName      string // Name of the target workflow (required unless Workflow is set)
    Workflow          any    // Registered scheduled workflow function (Context only; takes precedence over WorkflowName)
    ObjectName        string // Durable object type, if any
    ObjectID          string // Durable object instance ID
    QueuePartitionKey string // Partition for scheduled runs
    WorkflowClassName string // Optional class/namespace name for cross-language dispatch
    Context           any    // Optional user-defined context (serialized as JSON) passed to each scheduled invocation; decode with DecodeScheduleContext
    AutomaticBackfill bool   // Backfill missed ticks when the schedule is reloaded after downtime
    CronTimezone      string // Optional IANA timezone used to interpret the cron expression
    QueueName         string // Optional queue to route scheduled invocations to (defaults to the internal queue)
    ApplicationName   string // Optional application that owns the schedule and runs its workflows (defaults to the caller's application)
    ShardKey          string // The shard key the schedule's workflows run under: required on a sharded system database, an error otherwise
}
```

Field notes:

- **Workflow vs. WorkflowName**: from a `Context`, set `Workflow` to a scheduled workflow function already registered via [`RegisterWorkflow`](./workflows-steps.md#registerworkflow). From a [standalone client](./dbos-context.md#newclient) (or to target a workflow owned by another process or language), set `WorkflowName` instead. If both are set, `Workflow` wins.
- **WorkflowClassName**: set when the target workflow is owned by a runtime that dispatches by class name (e.g. a Python class-based workflow).
- **Context**: an arbitrary value serialized as JSON and passed to each scheduled invocation as [`ScheduledWorkflowInput.Context`](#scheduledworkflowinput); decode it in the workflow with [`DecodeScheduleContext`](#decodeschedulecontext).
- **AutomaticBackfill**: backfill missed ticks whenever the schedule is reloaded after downtime, or when a paused schedule is resumed. Missed ticks are computed with the schedule's **current** cron expression, over the window from the last fire to now. If you change a schedule's cron expression (e.g. with [`ApplySchedules`](#applyschedules)) while it is not running, the backfill generates one execution per tick of the *new* expression across that entire window—including times the old expression would never have matched.
- **CronTimezone**: an [IANA timezone](https://en.wikipedia.org/wiki/List_of_tz_database_time_zones) name (e.g. `"America/New_York"`) in which to interpret the cron expression. Defaults to UTC.
- **QueueName**: route each scheduled invocation to the named [queue](./queues.md) instead of the default internal queue.
- **QueuePartitionKey** specifies the partition for a [partitioned queue](../tutorials/queue-tutorial.md#partitioning-queues). Set it together with `QueueName`.
- **ObjectName** and **ObjectID** identify the [durable object](../tutorials/durable-objects.md#scheduling-and-debouncing) to run the method on. Set both and omit `WorkflowClassName`. Use the method expression for `Workflow` on a `Context` or its registered `WorkflowName` on a client.
- **ApplicationName**: the application that owns this schedule and runs its workflows. Defaults to the creating context's own application (for a [standalone client](./dbos-context.md#newclient), its `AppName`). Always set an application name either here or in the client's configuration if multiple applications [share a system database](../../explanations/sharing-a-system-database.md).
- **ShardKey**: the [shard key](../tutorials/sharding.md) under which the schedule's workflows run. Required on a sharded system database, and an error on an unsharded one.

The workflow function must conform to:

```go
type ScheduledWorkflowFunc func(ctx Context, input ScheduledWorkflowInput) (any, error)
```

### CreateSchedule

```go
func CreateSchedule(ctx Client, spec ScheduleSpec) error
```

Create a new schedule.
Fails if a schedule with the same name already exists.
The reconciler loop picks the new schedule up on its next tick and installs it in the cron scheduler.

**Parameters:**
- **ctx**: The DBOS client or context.
- **spec**: A [`ScheduleSpec`](#schedulespec) describing the schedule.

**Example:**

```go
// From a Context, with a registered workflow function:
err := dbos.CreateSchedule(ctx, dbos.ScheduleSpec{
    ScheduleName:      "my-schedule",
    Workflow:          myPeriodicTask,
    Schedule:          "0 */5 * * * *",
    Context:           "my context",
    AutomaticBackfill: true,
})

// From a standalone client, by workflow name:
err = dbos.CreateSchedule(client, dbos.ScheduleSpec{
    ScheduleName: "my-schedule",
    WorkflowName: "myPeriodicTask",
    Schedule:     "0 */5 * * * *",
})
```

### ApplySchedules

```go
func ApplySchedules(ctx Client, schedules []ScheduleSpec) error
```

Atomically create or update a list of schedules in a single transaction.
Existing schedules are upserted by name: all definition fields (workflow name and class, cron expression, context, timezone, queue, and backfill flag) are replaced with the new entry's values, while the schedule's ID, status, and last-fired time are preserved.
Useful for defining a fixed set of static schedules on application start.

`ApplySchedules` cannot be called from within a workflow.

:::warning
Because every definition field is replaced, omitting an optional field on re-apply clears it.
In particular, a schedule previously routed to a named queue reverts to the internal queue if the new entry does not set `QueueName`.
:::

**Example:**

```go
err := dbos.ApplySchedules(ctx, []dbos.ScheduleSpec{
    {ScheduleName: "a", Workflow: workflowA, Schedule: "0 */10 * * * *"},
    {ScheduleName: "b", Workflow: workflowB, Schedule: "0 0 0 * * *"},
})
```

### GetSchedule

```go
func GetSchedule(ctx Client, scheduleName string) (WorkflowSchedule, error)
```

Retrieve a [`WorkflowSchedule`](#workflowschedule) by name. If no schedule with that name exists, the returned error matches `dbos.ErrScheduleNotFound`.

### ListSchedules

```go
func ListSchedules(ctx Client, opts ...ListSchedulesOption) ([]WorkflowSchedule, error)
```

List schedules, optionally filtered.
By default, only schedules owned by the calling context's application (plus schedules owned by no application) are listed; a [standalone client](./dbos-context.md#newclient) with no `AppName` lists every application's schedules.

#### WithScheduleStatuses

```go
func WithScheduleStatuses(statuses ...ScheduleStatus) ListSchedulesOption
```

Filter by one or more [`ScheduleStatus`](#schedulestatus) values.

#### WithScheduleWorkflowNames

```go
func WithScheduleWorkflowNames(names ...string) ListSchedulesOption
```

Filter by workflow name(s). Use the fully qualified name or the custom name registered via [`WithWorkflowName`](./workflows-steps.md#withworkflowname).

#### WithScheduleNamePrefixes

```go
func WithScheduleNamePrefixes(prefixes ...string) ListSchedulesOption
```

Filter by schedule name prefix(es).
Prefixes match literally: `_` and `%` are not wildcards.

#### WithScheduleNames

```go
func WithScheduleNames(names ...string) ListSchedulesOption
```

Filter by exact schedule name(s).

#### WithScheduleApplicationNames

```go
func WithScheduleApplicationNames(names ...string) ListSchedulesOption
```

List schedules owned by these applications (schedules owned by no application are always included).

### PauseSchedule

```go
func PauseSchedule(ctx Client, scheduleName string) error
```

Pause a schedule so it stops firing. The schedule's cron entry is removed on the next reconciler tick.

### ResumeSchedule

```go
func ResumeSchedule(ctx Client, scheduleName string) error
```

Resume a paused schedule. If the schedule was created with `AutomaticBackfill: true` (see [`ScheduleSpec`](#schedulespec)), missed ticks during the pause are backfilled.

### DeleteSchedule

```go
func DeleteSchedule(ctx Client, scheduleName string) error
```

Delete a schedule. The schedule's cron entry is removed on the next reconciler tick.

### BackfillSchedule

```go
func BackfillSchedule(ctx Client, scheduleName string, start, end time.Time) ([]string, error)
```

Backfill missed executions for the range `[start, end]`, returning the IDs of the enqueued workflows.
Already-executed ticks are automatically skipped, so it is safe to overlap ranges.
Cannot be called from within a workflow.

**Example:**

```go
ids, err := dbos.BackfillSchedule(ctx, "my-schedule",
    time.Date(2025, 1, 1, 0, 0, 0, 0, time.UTC),
    time.Date(2025, 1, 2, 0, 0, 0, 0, time.UTC),
)
```

### TriggerSchedule

```go
func TriggerSchedule[R any](ctx Client, scheduleName string) (WorkflowHandle[R], error)
```

Trigger a schedule to fire immediately and return a [`WorkflowHandle`](./workflows-steps.md#workflowhandle) for the enqueued workflow.
The generic `TriggerSchedule` returns a typed handle whose `GetResult` decodes the triggered workflow's output into type `R`.
Cannot be called from within a workflow.

## Application Versions

DBOS tracks each application version that has launched against the system database.
You can use these methods to inspect the registered versions and control which one is treated as latest&mdash;for example, to recover workflows onto a specific version after a rollout.

Versions are tracked per application: if multiple applications [share a system database](../../explanations/sharing-a-system-database.md), these methods only see versions registered by the calling handle's application (plus versions owned by no application), so one application's deployments do not affect which version its peers consider latest.
A [standalone client](./dbos-context.md#newclient) with no `AppName` sees every application's versions.

### VersionInfo

```go
type VersionInfo struct {
    ID              string // Internal version ID
    Name            string // Application version name
    Timestamp       int64  // Epoch milliseconds; the most recent timestamp identifies the latest version
    CreatedAt       int64  // Epoch milliseconds at which the version was first registered
    ApplicationName string // Owning application; empty if the version is owned by no application
}
```

### ListApplicationVersions

```go
func ListApplicationVersions(ctx Client) ([]VersionInfo, error)
```

Return every application version registered in the system database, ordered by timestamp (newest first).

**Parameters:**
- **ctx**: The DBOS client or context.

### GetLatestApplicationVersion

```go
func GetLatestApplicationVersion(ctx Client) (VersionInfo, error)
```

Return the application version with the most recent timestamp.
If no versions are registered, the returned error matches `dbos.ErrNoApplicationVersions`.

**Parameters:**
- **ctx**: The DBOS client or context.

### SetLatestApplicationVersion

```go
func SetLatestApplicationVersion(ctx Client, versionName string) error
```

Mark the named application version as latest by updating its timestamp to the current time.
Promoting a version registered by a different application returns an error.

**Parameters:**
- **ctx**: The DBOS client or context.
- **versionName**: The name of the registered application version to mark as latest.

## Application Rename

### RenameApplication

```go
func RenameApplication(ctx Client, input RenameApplicationInput) (ApplicationRowCounts, error)
```

```go
type RenameApplicationInput struct {
    OldName            string // The application's previous name. Empty moves nothing but the unclaimed rows, so it requires AdoptUnclaimedRows.
    NewName            string // The application that ends up owning the rows. Required.
    BatchSize          int    // Completed workflows and steps re-owned per transaction. Zero defaults to DefaultRenameBatchSize (10,000).
    AdoptUnclaimedRows bool   // Also transfer rows no application owns.
}

type ApplicationRowCounts struct {
    Queues    int64 `json:"queues"`
    Schedules int64 `json:"schedules"`
    Versions  int64 `json:"versions"`
    Workflows int64 `json:"workflows"`
    Steps     int64 `json:"steps"`
}
```

Every workflow, step, queue, schedule, and application version is owned by the application (identified by its configured [`AppName`](./configuration.md)) that created it.
After renaming an application, use this method (or the `dbos rename-application` [CLI command](./cli.md)) to transfer everything owned by the old name to the new name.
Returns the number of rows transferred, by table.

Queues, schedules, versions, and in-flight workflows are transferred in a single transaction; completed workflows and their steps are then transferred in batches of `BatchSize`.
The operation is idempotent: if interrupted, running it again resumes where it left off.

Set `AdoptUnclaimedRows` to also transfer rows owned by no application, such as rows created before upgrading to a DBOS version supporting application ownership.

Renaming an application is not supported on a [sharded system database](../tutorials/sharding.md).

:::warning
Stop the application being renamed before running this.
A running application would race the rename, creating new work under its old name.
:::

## Shard Keys

:::info
Sharding is part of the [DBOS Enterprise Extensions](../../enterprise-extensions.md) package and requires a [DBOS Enterprise](https://www.dbos.dev/dbos-pricing) plan.
:::

On a [sharded system database](../tutorials/sharding.md), bind workflow IDs to their shard keys on a context to address those workflows by ID.

### BindShardKey

```go
func BindShardKey[C Client](ctx C, workflowID, key string) C
```

Return a copy of `ctx` in which `workflowID` is bound to the shard key `key`.
Every operation run on the returned context that addresses this workflow by ID ([`CancelWorkflow`](#cancelworkflow), [`ResumeWorkflow`](#resumeworkflow), [`ForkWorkflow`](#forkworkflow), [`GetEvent`](#getevent), [`RetrieveWorkflow`](#retrieveworkflow), [`GetWorkflowSteps`](#getworkflowsteps), [`ListWorkflows`](#listworkflows) by ID, [`Send`](#send), ...) uses the bound key.
Bindings add to those already on `ctx` and never change `ctx` itself; an empty key binds nothing.

A [`WorkflowHandle`](./workflows-steps.md#workflowhandle) carries its workflow's shard key, so its `GetResult` and `GetStatus` need no binding, and a workflow addresses itself without binding.

```go
value, err := dbos.GetEvent[string](dbos.BindShardKey(ctx, workflowID, "tenant-a"), workflowID, "status", time.Minute)
```

**Parameters:**
- **ctx**: The DBOS client or context.
- **workflowID**: The ID of the workflow to bind.
- **key**: The workflow's shard key.

### BindShardKeys

```go
func BindShardKeys[C Client](ctx C, keys map[string]string) C
```

Like [`BindShardKey`](#bindshardkey), but binds each workflow ID in `keys` to its shard key.

```go
keyed := dbos.BindShardKeys(ctx, map[string]string{"order-1": "tenant-a", "order-2": "tenant-b"})
err := dbos.CancelWorkflow(keyed, "order-1")
```

**Parameters:**
- **ctx**: The DBOS client or context.
- **keys**: A map from workflow ID to shard key.

## DBOS Variables

### GetWorkflowID

```go
func GetWorkflowID(ctx Context) (string, error)
```

Return the ID of the current workflow, if in a workflow. Returns an error if not called from within a workflow context.

**Parameters:**
- **ctx**: The DBOS context.

### GetStepID

```go
func GetStepID(ctx Context) (int, error)
```

Return the current value of the step counter within a workflow (the ID of the most recently started step). Returns an error if not called from within a workflow context.

**Parameters:**
- **ctx**: The DBOS context.

### GetAuthenticatedUser

```go
func GetAuthenticatedUser(ctx Context) (string, error)
```

Return the authenticated user of the current workflow, as set with [`WithAuthenticatedUser`](./workflows-steps.md#withauthenticateduser) (or [`WithEnqueueAuthenticatedUser`](#withenqueueauthenticateduser)) or inherited from the parent workflow.
It can be called from a workflow or from one of its steps.
Returns an empty string if the workflow has no authenticated user, and an error if not called from within a workflow context.

**Parameters:**
- **ctx**: The DBOS context.

### GetShardKey

```go
func GetShardKey(ctx Context) (string, error)
```

Return the [shard key](../tutorials/sharding.md) of the current workflow.
Returns an empty string on an unsharded system database, and an error if not called from within a workflow context.

**Parameters:**
- **ctx**: The DBOS context.

## Portable Serialization Options and Types

These options enable [cross-language interoperability](../../explanations/portable-workflows.md) by using the portable JSON serialization format.

### WithPortableSend

```go
func WithPortableSend() SendOption
```

Configure [`Send`](#send) or [`SendBulk`](#sendbulk) to use the portable JSON serializer, enabling cross-language message passing.

### WithPortableSetEvent

```go
func WithPortableSetEvent() SetEventOption
```

Configure [`SetEvent`](#setevent) to use the portable JSON serializer, enabling cross-language event consumption.

### WithPortableWriteStream

```go
func WithPortableWriteStream() WriteStreamOption
```

Configure [`WriteStream`](#writestream) to use the portable JSON serializer, enabling cross-language stream reading.

### WithReadStreamSnapshot

```go
func WithReadStreamSnapshot() ReadStreamOption
```

Configure [`ReadStream`](#readstream) to return as soon as all currently-available values have been drained, instead of blocking until the stream is closed or the workflow becomes inactive.

### WithReadStreamFromOffset

```go
func WithReadStreamFromOffset(offset int) ReadStreamOption
```

Configure [`ReadStream`](#readstream) to start reading from the given base offset (zero-indexed). Combined with [`WithReadStreamSnapshot`](#withreadstreamsnapshot), this allows you to poll a stream incrementally.

### PortableWorkflowError

```go
type PortableWorkflowError struct {
    Name    string // The error type/class name
    Message string // Human-readable error message
    Code    any    // Optional application-specific error code
    Data    any    // Optional structured error details
}
```

A structured error type for workflows using portable serialization.
Portable workflows automatically serialize errors in this format.

```go
return nil, &dbos.PortableWorkflowError{
    Name:    "ValidationError",
    Message: "invalid input",
    Code:    400,
}
```

### PortableWorkflowArgs

```go
type PortableWorkflowArgs struct {
    PositionalArgs []any          `json:"positionalArgs"`
    NamedArgs      map[string]any `json:"namedArgs"`
}
```

The cross-language envelope for workflow inputs.
When passed as the input to [`Enqueue`](#enqueue), portable JSON serialization is used automatically; to enqueue a Go input in this format instead, pass [`WithEnqueuePortableWorkflow`](#withenqueueportableworkflow).
Further, a portable workflow ran with [`RunWorkflow`](workflows-steps.md#runworkflow) will serialize its input in this format automatically.

```go
args := dbos.PortableWorkflowArgs{
    PositionalArgs: []any{"order-123", 42},
}
handle, err := dbos.Enqueue[any](
    client, "queue", "target_workflow", args,
)
```

## Alerting

### SetAlertHandler

```go
func SetAlertHandler(ctx Context, handler AlertHandler)
```

```go
type AlertHandler func(name string, message string, metadata map[string]string)
```

Register a handler to receive [alerts](../../conductor/alerting.md) from Conductor.
The handler function is called with three arguments:

- **name**: The type of alert rule. One of `WorkflowFailure`, `SlowQueue`, or `UnresponsiveApplication`.
- **message**: The alert message.
- **metadata**: A map of string key-value pairs with additional alert information.

Only one alert handler may be registered per application, and it must be registered before [`Launch`](./dbos-context.md#launch) is called.
If no handler is registered, alerts are logged automatically.

**Example syntax:**

```go
dbos.SetAlertHandler(dbosContext, func(ruleType string, message string, metadata map[string]string) {
    slog.Warn(fmt.Sprintf("Alert received: %s - %s", ruleType, message))
    for key, value := range metadata {
        slog.Warn(fmt.Sprintf("  %s: %s", key, value))
    }
})
```
