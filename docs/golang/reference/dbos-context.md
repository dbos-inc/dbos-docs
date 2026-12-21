---
sidebar_position: 10
title: DBOS Context & Client
description: API reference for the DBOS Context and Client in Go, used to launch DBOS, set workflow timeouts, and manage workflows from other applications.
pagination_prev: null
---

A DBOS Context is at the center of a DBOS-enabled application. Use it to register [workflows](../tutorials/workflow-tutorial.md), [queues](../tutorials/queue-tutorial.md) and perform [workflow management](../tutorials/workflow-management.md) tasks.

DBOS defines two interfaces:

- [`Client`](#client) owns every DBOS operation that only needs a connection to the system database, for instance listing workflows. Create a standalone client with [`NewClient`](#newclient) to perform these operations from outside a DBOS application.
- [`Context`](#context) **extends `Client`** and adds what requires a DBOS runtime, like running workflows and steps. Launching `Context` starts all background resources a DBOS process needs, like the queue runner. Create one with [`NewContext`](#newcontext). It also extends Go's [`context.Context`](https://pkg.go.dev/context#Context) and carries essential state across workflow execution: workflows and steps receive a new `Context` spun out of the root `Context` you manage, and a `Context` can be used to set [workflow timeouts](../tutorials/workflow-tutorial.md#workflow-timeouts).

Because every `Context` **is** a `Client`, anywhere a `Client` is accepted you can pass either a standalone client or a (launched or unlaunched) `Context`.

## Client

```go
type Client interface {
    context.Context

    // Workflow operations
    Enqueue(_ Client, queueName string, workflowName string, input any, opts ...EnqueueOption) (WorkflowHandle[any], error)
    Send(_ Client, destinationID string, message any, topic string, opts ...SendOption) error
    SendBulk(_ Client, messages []SendMessage, opts ...SendOption) error
    GetEvent(_ Client, targetWorkflowID string, key string, timeout time.Duration) (any, error)
    ReadStream(_ Client, workflowID string, key string, opts ...ReadStreamOption) ([]any, bool, error)
    ReadStreamAsync(_ Client, workflowID string, key string) (<-chan StreamValue[any], error)

    StoreExternalObject(_ Client, value any, opts ...StoreExternalObjectOption) (ExternalObjectRef, error)
    LoadExternalObject(_ Client, ref ExternalObjectRef, opts ...LoadExternalObjectOption) (any, error)

    // Workflow management
    RetrieveWorkflow(_ Client, workflowID string) (WorkflowHandle[any], error)
    CancelWorkflow(_ Client, workflowID string, opts ...CancelWorkflowOption) error
    CancelWorkflows(_ Client, workflowIDs []string, opts ...CancelWorkflowOption) error
    SetWorkflowAttributes(_ Client, workflowID string, attributes map[string]any, opts ...SetWorkflowAttributesOption) error
    SetWorkflowDelay(_ Client, workflowID string, opts ...SetWorkflowDelayOption) error
    ResumeWorkflow(_ Client, workflowID string, opts ...ResumeWorkflowOption) (WorkflowHandle[any], error)
    ResumeWorkflows(_ Client, workflowIDs []string, opts ...ResumeWorkflowOption) ([]WorkflowHandle[any], error)
    RewindWorkflow(_ Client, workflowID string, opts ...RewindWorkflowOption) (WorkflowHandle[any], error)
    ForkWorkflow(_ Client, input ForkWorkflowInput) (WorkflowHandle[any], error)
    ForkWorkflows(_ Client, input ForkWorkflowsInput) ([]WorkflowHandle[any], error)
    ListWorkflows(_ Client, opts ...ListWorkflowsOption) ([]WorkflowStatus, error)
    GetWorkflowSteps(_ Client, workflowID string, opts ...GetWorkflowStepsOption) ([]StepInfo, error)
    GetWorkflowAggregates(_ Client, input GetWorkflowAggregatesInput) ([]WorkflowAggregateRow, error)
    GetStepAggregates(_ Client, input GetStepAggregatesInput) ([]StepAggregateRow, error)
    DeleteWorkflow(_ Client, workflowID string, opts ...DeleteWorkflowOption) error
    DeleteWorkflows(_ Client, workflowIDs []string, opts ...DeleteWorkflowOption) error
    BindShardKeys(_ Client, keys map[string]string) Client
    BindShardKey(_ Client, workflowID, key string) Client

    // Queue management
    RegisterQueue(_ Client, name string, options ...QueueOption) (Queue, error)
    RetrieveQueue(_ Client, name string) (Queue, error)
    ListQueues(_ Client, opts ...ListQueuesOption) ([]Queue, error)
    DeleteQueue(_ Client, name string) error

    // Schedule management
    CreateSchedule(_ Client, spec ScheduleSpec) error
    ApplySchedules(_ Client, schedules []ScheduleSpec) error
    PauseSchedule(_ Client, scheduleName string) error
    ResumeSchedule(_ Client, scheduleName string) error
    DeleteSchedule(_ Client, scheduleName string) error
    GetSchedule(_ Client, scheduleName string) (WorkflowSchedule, error)
    ListSchedules(_ Client, opts ...ListSchedulesOption) ([]WorkflowSchedule, error)
    BackfillSchedule(_ Client, scheduleName string, start, end time.Time) ([]string, error)
    TriggerSchedule(_ Client, scheduleName string) (WorkflowHandle[any], error)

    // Application management
    ListApplicationVersions(_ Client) ([]VersionInfo, error)
    GetLatestApplicationVersion(_ Client) (VersionInfo, error)
    SetLatestApplicationVersion(_ Client, versionName string) error
    RenameApplication(_ Client, input RenameApplicationInput) (ApplicationRowCounts, error)

    CheckConnection(_ Client) error
    Shutdown(_ Client, timeout time.Duration) error
}
```

## Context

```go
type Context interface {
    Client

    // Context Lifecycle
    Launch() error

    // Workflow operations
    RunAsStep(_ Context, fn StepFunc, opts ...StepOption) (any, error)
    RunAsTransaction(_ Context, ds *DataSource, fn TxnFunc, opts ...StepOption) (any, error)
    RunWorkflow(_ Context, fn WorkflowFunc, input any, opts ...WorkflowOption) (WorkflowHandle[any], error)
    Go(_ Context, fn StepFunc, opts ...StepOption) (<-chan StepOutcome[any], error)
    Select(_ Context, channels []<-chan StepOutcome[any]) (any, error)
    Recv(_ Context, topic string, timeout time.Duration, opts ...RecvOption) (any, error)
    SetEvent(_ Context, key string, message any, opts ...SetEventOption) error
    WriteStream(_ Context, key string, value any, opts ...WriteStreamOption) error
    CloseStream(_ Context, key string) error
    Sleep(_ Context, duration time.Duration, opts ...SleepOption) (time.Duration, error)
    Patch(_ Context, patchName string) (bool, error)
    DeprecatePatch(_ Context, patchName string) error
    GetWorkflowID() (string, error)        // Only available within workflows
    GetStepID() (int, error)               // Only available within workflows
    GetAuthenticatedUser() (string, error) // Only available within workflows
    GetShardKey() (string, error)          // Only available within workflows

    // Durable objects
    Ref(_ Context, objectType reflect.Type, objectID string) (any, error)
    GetObjectState(_ Context, object any, key string) (any, bool, error)
    GetObjectStates(_ Context, object any, keys []string) (map[string]any, error)
    SetObjectState(_ Context, object any, key string, value any, opts ...SetObjectStateOption) error
    SetObjectStates(_ Context, object any, values map[string]any, opts ...SetObjectStateOption) error
    ClearObjectState(_ Context, object any, key string) error
    ClearAllObjectState(_ Context, object any) error
    ObjectStateKeys(_ Context, object any) ([]string, error)

    // Workflow management
    RecoverWorkflows(_ Context, executorIDs []string) ([]WorkflowHandle[any], error)

    // Registration
    ListRegisteredWorkflows(_ Context) []WorkflowRegistryEntry
    ListenQueues(_ Context, names ...string)
    ListenedQueues(_ Context) []string

    // Accessors
    GetApplicationVersion() string
    GetExecutorID() string
    GetApplicationID() string

    // Context management
    From(_ Context, ctx context.Context) Context
    WithoutCancel(_ Context) Context
    WithTimeout(_ Context, timeout time.Duration) (Context, context.CancelFunc)
    WithDeadlineCause(_ Context, deadline time.Time, cause error) (Context, context.CancelFunc)
    WithValue(key, val any) Context
    WithCancel() (Context, context.CancelFunc)
    WithCancelCause() (Context, context.CancelCauseFunc)

    // Alert handling
    SetAlertHandler(handler AlertHandler) // Must be called before Launch
}
```

## Who can do what

- **Client operations** are available on a standalone database client and on a `Context` before or after `Launch()`. A client [connected through Conductor](#connecting-through-conductor) supports a subset of these operations. See [Calling DBOS operations from steps](./workflows-steps.md#calling-dbos-operations-from-steps) for operations available inside a step. When called on a workflow's `Context`, workflow operations are checkpointed as steps (`DBOS.*` step names in the workflow's step list).
- **`Launch()`, workflow registration ([`RegisterWorkflow`](./workflows-steps.md#registerworkflow)), and `SetAlertHandler`** require a `Context`; registration and `SetAlertHandler` must happen before `Launch()`.
- **Starting workflows (with [`RunWorkflow`](./workflows-steps.md#runworkflow))** requires a launched `Context`.
- **Workflow-scope methods** ([`RunAsStep`](./workflows-steps.md#runasstep), [`Recv`](./methods.md#recv), [`SetEvent`](./methods.md#setevent), [`WriteStream`](./methods.md#writestream), [`CloseStream`](./methods.md#closestream), [`Sleep`](./methods.md#sleep), [`GetWorkflowID`](./methods.md#getworkflowid), [`GetStepID`](./methods.md#getstepid), [`GetAuthenticatedUser`](./methods.md#getauthenticateduser), [`GetShardKey`](./methods.md#getshardkey), [`Patch`](./workflows-steps.md#patch)) can only be called on the `Context` a workflow function receives.
- [Durable object state](../tutorials/durable-objects.md#durable-object-state) requires a launched `Context`. You can access it inside and outside workflows.
- [`RecoverWorkflows`](./methods.md#recoverworkflows) requires a launched `Context` outside workflows and steps.

In practice, never call the interface methods directly — call their mirror package-level functions instead. These are strongly typed (generic) and the interface methods are not.

## Lifecycle
### NewContext

You can create a DBOS context using `NewContext`, which takes a [`Config`](./configuration.md) object where `AppName` and one of `DatabaseURL`, `SystemDBPool`, or `SQLiteSystemDB` are mandatory.

```go
func NewContext(ctx context.Context, inputConfig Config) (Context, error)
```

For example:
```go
dbosContext, err := dbos.NewContext(context.Background(), dbos.Config{
    AppName:            "dbos-starter",
    ApplicationVersion: "0.1.0",
    DatabaseURL:        os.Getenv("DBOS_SYSTEM_DATABASE_URL"),
})
if err != nil {
    panic(err)
}
```

`NewContext` connects to your system database and runs any pending schema migrations — see [System database startup](./configuration.md#system-database-startup).
The newly created Context must be launched with `Launch()` before running workflows and should be shut down with `Shutdown()` at program termination.
Before launch, a `Context` can already be used for every [`Client`](#client) operation.

`AppName` is the application on whose behalf this context acts. Always set `AppName` if multiple applications [share a system database](../../explanations/sharing-a-system-database.md).

### Launch

```go
dbos.Launch(ctx Context) error
```

Launch the following resources managed by a `Context`:
- A [system database connection pool](../../explanations/system-tables.md)
- A [workflow scheduler](../tutorials/scheduled-workflows.md)
- Any registered [Kafka consumers](../tutorials/kafka-integration.md)
- A [workflow queue runner](../tutorials/queue-tutorial.md)
- A workflow timeouts monitor, which durably cancels this application's workflows past their deadline
- (Optionally) a [Conductor connection](./configuration.md#connecting-to-conductor)

In addition, `Launch()` may perform [workflow recovery](../../architecture.md#how-workflow-recovery-works): it re-enqueues this executor's `PENDING` workflows on the current application version. [`RecoverWorkflows`](./methods.md#recoverworkflows) can recover a stopped executor's workflows across versions.
Recovery is skipped when Conductor is configured (a `ConductorAPIKey` is set, or the application runs in DBOS Cloud), where [Conductor manages recovery](../../conductor/distributed-recovery.md).
`Launch()` should be called by your program during startup before running any workflows.

`Launch()` must be called on the `Context` returned by `NewContext`.
Calling it on a context derived from that one (with [`WithTimeout`](#withtimeout), [`WithValue`](#withvalue), [`From`](#from), and so on) returns an error.

### NewClient

```go
func NewClient(ctx context.Context, config ClientConfig) (Client, error)
```

Create a standalone `Client` to interact with a DBOS application through its system database or [through Conductor](#connecting-through-conductor).
Set exactly one of `DatabaseURL`, `SystemDBPool`, `SQLiteSystemDB`, or `ConductorAPIKey`.

**Parameters:**
- `ctx`: A context for initialization operations
- `config`: A `ClientConfig` object with connection and application settings

```go
type ClientConfig struct {
    DatabaseURL            string          // Connection string to your system database. May be a PostgreSQL (postgres://...) or SQLite (sqlite:...) URL.
    AppName                string          // The target application (required with ConductorAPIKey)
    ConductorAPIKey        string          // Reach AppName through Conductor
    ConductorURL           string          // WebSocket URL for self-hosted Conductor
    SystemDBPool           *pgxpool.Pool   // A custom Postgres/CockroachDB connection pool. Optional; takes precedence over DatabaseURL. Mutually exclusive with SQLiteSystemDB.
    SQLiteSystemDB         *sql.DB         // A custom SQLite handle (e.g. from modernc.org/sqlite). Optional; takes precedence over DatabaseURL. Mutually exclusive with SystemDBPool.
    DatabaseSchema         string          // Database schema name (defaults to "dbos")
    Logger                 *slog.Logger    // Optional custom logger
    Serializer             Serializer[any] // Optional custom serializer (defaults to JSON). See the serialization reference.
    SystemDBStartupTimeout time.Duration   // Maximum time for system database connection and schema verification (default: 2 minutes)
    SystemDBIdleTransactionTimeout time.Duration // Postgres idle_in_transaction_session_timeout for the connections the client creates (default: 1 minute; negative leaves the server setting)
    ExternalStores         []ExternalStore // Stores used by the target application (database connections only)
    Sharding               bool            // Connect to a sharded system database, which needs go.dbos.dev/dbos-enterprise-go (default: false)
}
```

A standalone database client supports blocking operations such as `GetEvent` without opening a dedicated `LISTEN` connection.
To [store and load external objects](../tutorials/external-storage.md#storing-objects-outside-a-workflow), set `ExternalStores` to the same stores as the application.
Startup follows the same rules as `NewContext`, including `SystemDBStartupTimeout` — see [System database startup](./configuration.md#system-database-startup).
Unlike `NewContext`, a client never creates or migrates the system database: it verifies the schema instead, and `NewClient` fails if the system database is missing or behind the version this build of DBOS requires.
Migrate it from the application (`NewContext`) or out of band with the `dbos migrate` [CLI command](./cli.md).
Like `NewContext`, using a SQLite system database requires registering the SQLite driver with a blank import — see [Using SQLite](./configuration.md#using-sqlite).
To connect to a [sharded system database](../tutorials/sharding.md), set `Sharding`; this requires importing [`go.dbos.dev/dbos-enterprise-go`](./configuration.md#dbos-transact-enterprise), but not a DBOS Enterprise Extensions key.

Because workflows are not registered with a client, operations that take a workflow function reference on a `Context` take a workflow **name** (string) from a client — for example [`Enqueue`](./methods.md#enqueue), or the `WorkflowName` field of [`ScheduleSpec`](./methods.md#schedulespec).

`AppName` is the application on whose behalf this client acts: workflows the client enqueues and queues and schedules it registers are owned by that application, and the client's listing operations default to that application's rows.
A database client with no `AppName` sees every application's rows, but everything it creates is owned by no application.
Always set `AppName` if multiple applications [share a system database](../../explanations/sharing-a-system-database.md).

**Example syntax:**

```go
config := dbos.ClientConfig{
    DatabaseURL: os.Getenv("DBOS_SYSTEM_DATABASE_URL"),
}
client, err := dbos.NewClient(context.Background(), config)
if err != nil {
    log.Fatal(err)
}
defer dbos.Shutdown(client, 5*time.Second)
```

### Connecting Through Conductor

To [reach another application through Conductor](../../conductor/cross-app-communication.md), install `go.dbos.dev/dbos-enterprise-go` at the same minor version as `github.com/dbos-inc/dbos-transact-golang` and import it once.
Set `AppName` to the registered application name and `ConductorAPIKey` to a key with `application.read` and `application.write` permissions on that application.
If you self-host Conductor, also set `ConductorURL` to its WebSocket URL.
Leave `Sharding` and `ExternalStores` unset on a Conductor client.

```go
package main

import (
    "context"
    "log"
    "os"
    "time"

    "github.com/dbos-inc/dbos-transact-golang/dbos"
    _ "go.dbos.dev/dbos-enterprise-go"
)

func main() {
    client, err := dbos.NewClient(context.Background(), dbos.ClientConfig{
        AppName:         "fulfillment",
        ConductorAPIKey: os.Getenv("DBOS_CONDUCTOR_KEY"),
    })
    if err != nil {
        log.Fatal(err)
    }
    defer dbos.Shutdown(client, 5*time.Second)

    handle, err := dbos.Enqueue[string](client, "orders", "process_order", "order-123")
    if err != nil {
        log.Print(err)
        return
    }
    result, err := handle.GetResult()
    if err != nil {
        log.Print(err)
        return
    }
    log.Print(result)
}
```

`NewClient` checks the connection to Conductor. To check it again, call `dbos.CheckConnection(client)`.
See [Supported Operations and Limitations](../../conductor/cross-app-communication.md#supported-operations-and-limitations) for the subset of client operations available through Conductor.
If Conductor cannot relay a request or the executor rejects it, the call returns a `*dbos.ConductorRequestError`.
Its `Code` field holds Conductor's error code and `Retriable` indicates whether the request may succeed later.
The client does not retry the request automatically.

### Using a Client in a Workflow

Inside a workflow, use `remote := dbos.BindWorkflowContext(client, ctx)` to bind a standalone client to the calling workflow.
Use `remote` for operations such as `dbos.Enqueue` and `dbos.Send`.
DBOS records these calls and the returned handle's `GetStatus` and `GetResult` calls as steps of the calling workflow, whether the client uses a database or Conductor.
On replay, DBOS returns the recorded result or error without repeating the call.
By default, the calling application's name, workflow ID, and step determine the child workflow ID and message idempotency keys, so they stay stable across replays.

```go
remote := dbos.BindWorkflowContext(client, ctx)
handle, err := dbos.Enqueue[string](remote, "orders", "process_order", orderID)
if err != nil {
    return "", err
}
return handle.GetResult()
```

Use the bound copy only in that workflow body. Inside a step, use the original client.
Creating a client with `NewClient` or rebuilding it with `dbos.From` doesn't bind it, even when you pass a workflow context.

Asynchronous stream reads (`ReadStreamAsync`), `RetrieveQueue`, and queue setters aren't recorded. A bound client rejects `BackfillSchedule`, `TriggerSchedule`, `CheckConnection`, `LoadExternalObject`, calls with `WithEnqueueTransaction` or `WithSendTransaction`, and `GetResult` with `WithHandleSuspend`.

### CheckConnection

```go
func CheckConnection(ctx Client) error
```

Check the connection to the system database or, for a client configured with `ConductorAPIKey`, to Conductor.
Call this outside a workflow body or from a step.

### Shutdown
```go
dbos.Shutdown(c Client, timeout time.Duration) error
```

Gracefully shut down a `Context` or a standalone `Client`, waiting for resources to stop and cleaning up. Returns a non-nil error if the timeout expired before all resources stopped.

When you shut down a `Context`, the underlying `context.Context` will be cancelled, which signals all DBOS resources they should stop executing, including workflows and steps.
Shutting down a standalone `Client` closes its Conductor connection or releases its database resources.
`Shutdown` closes only a connection pool DBOS created itself: a pool you supplied (`SystemDBPool` or `SQLiteSystemDB`) is yours to close after `Shutdown` returns.

Like `Launch()`, `Shutdown()` must be called on the `Context` returned by `NewContext` (or the `Client` returned by `NewClient`); calling it on a derived context returns an error.

**Parameters:**
- **timeout**: The time to wait for DBOS resources to gracefully terminate.

## Context management

### WithTimeout

```go
func WithTimeout(ctx Context, timeout time.Duration) (Context, context.CancelFunc)
```

`WithTimeout` returns a copy of the DBOS context with a timeout. The returned context will be canceled after the specified duration. See [workflow timeouts](../tutorials/workflow-tutorial.md#workflow-timeouts) for usage.

### WithDeadlineCause

```go
func WithDeadlineCause(ctx Context, deadline time.Time, cause error) (Context, context.CancelFunc)
```

`WithDeadlineCause` behaves like [`WithTimeout`](#withtimeout) but takes an absolute deadline and an error to report as the cause, like [`context.WithDeadlineCause`](https://pkg.go.dev/context#WithDeadlineCause).
A workflow started under the returned context carries the deadline as its durable timeout.

### WithoutCancel

```go
func WithoutCancel(ctx Context) Context
```

`WithoutCancel` returns a copy of the DBOS context that is not canceled when the parent context is canceled. This is useful to detach child workflows from their parent's timeout.

### WithCancel

```go
func WithCancel(ctx Context) (Context, context.CancelFunc)
```

`WithCancel` returns a copy of the DBOS context that can be manually canceled, along with a `CancelFunc`. Cancelling propagates to workflows and steps running under the returned context. You must call the returned `CancelFunc` (e.g. with `defer`) when the derived context is no longer needed to release its resources.

### WithCancelCause

```go
func WithCancelCause(ctx Context) (Context, context.CancelCauseFunc)
```

`WithCancelCause` behaves like [`WithCancel`](#withcancel) but returns a [`context.CancelCauseFunc`](https://pkg.go.dev/context#CancelCauseFunc), letting you supply an error describing why the context was canceled. The cause can later be retrieved with [`context.Cause`](https://pkg.go.dev/context#Cause).

### WithValue

```go
func WithValue(ctx Context, key, val any) Context
```

`WithValue` returns a copy of the DBOS context with the given key-value pair, like [`context.WithValue`](https://pkg.go.dev/context#WithValue) but preserving DBOS context capabilities.

### From

```go
func From(dbosCtx Context, ctx context.Context) Context
```

`From` returns a copy of `dbosCtx` whose embedded `context.Context` is replaced by `ctx`.
The returned Context takes its deadline, cancellation, and values entirely from `ctx`; `dbosCtx` contributes only the DBOS runtime state (system database, registries, configuration, logger).
`ctx` must descend from a `context.Context` provided by DBOS (e.g., the first argument of a workflow or step function), because DBOS metadata such as the current workflow state travels in context values.
Returns nil if either argument is nil.

## Context metadata
### GetApplicationVersion

```go
func GetApplicationVersion(ctx Context) string
```

`GetApplicationVersion` returns the application version for this context.

### GetExecutorID

```go
func GetExecutorID(ctx Context) string
```

`GetExecutorID` returns the executor ID for this context.

### GetApplicationID

```go
func GetApplicationID(ctx Context) string
```

`GetApplicationID` returns the application ID for this context (set in DBOS Cloud; empty otherwise).

### ListRegisteredWorkflows

```go
func ListRegisteredWorkflows(ctx Context) []WorkflowRegistryEntry
```

```go
type WorkflowRegistryEntry struct {
	MaxRetries      int    // Maximum recovery attempts before dead-lettering (set via WithMaxRecoveryAttempts); not step retries
	Name            string
	FQN             string // Fully qualified name of the workflow function. For configured instances, qualified with the config name.
	ClassName       string // Receiver type name for configured instance workflows
	ConfigName      string // Config name for configured instance workflows
}
```

`ListRegisteredWorkflows` Lists the context's workflow registry.
