---
sidebar_position: 60
title: DBOS Client
title_meta: DBOS Client API Reference for Rust
description: API reference for the DBOS Client in Rust, used to enqueue, monitor, message, and manage durable workflows from another application.
toc_max_heading_level: 3
---

A [`Client`](https://docs.rs/dbos/latest/dbos/struct.Client.html) reaches a DBOS application through its system database or [through Conductor](#connecting-through-conductor).
It runs no workflows, recovers nothing and dequeues nothing.
It is cheap to clone.

```rust
let client = dbos::Client::connect(dbos::ClientConfig::from_env()).await?;
let handle: dbos::WorkflowHandle<String> =
    client.enqueue("process_order", "orders", "order-123").await?;
let result = handle.result().await?;
client.close().await;
```

Most client calls return a [`PendingStep`](./workflows-steps.md#pendingstep), which you await; [from a workflow](#using-a-client-in-a-workflow), each is recorded as a step.

A client has no registered workflows, so the type parameters of the handles it returns state what each workflow returns; nothing checks them until the result is decoded.

### connect

```rust
pub async fn connect(config: ClientConfig) -> dbos::Result<Client>;
```

Connect to the system database or Conductor as specified by [`ClientConfig`](./configuration.md#clientconfig).

### Connecting Through Conductor

To [reach another application through Conductor](../../conductor/cross-app-communication.md), add the `dbos-enterprise` crate at the same version as `dbos`.
Pass the target application's registered name and an API key with `application.read` and `application.write` permissions on that application.

```rust
use dbos::{Client, ClientConfig, WorkflowHandle};

let config = ClientConfig::conductor(
    std::env::var("DBOS_CONDUCTOR_KEY")?,
    "fulfillment",
    dbos_enterprise::enterprise(),
);
let client = Client::connect(config).await?;
let handle: WorkflowHandle<String> =
    client.enqueue("process_order", "orders", "order-123").await?;
println!("{}", handle.result().await?);
client.close().await;
```

If you self-host Conductor, set the WebSocket URL on [`ClientConductor`](./configuration.md#clientconnectionconductor).
A failed request returns `Error::ConductorRequest` with an optional error code and a `retriable` flag. The client does not retry the request automatically.

Operations [unavailable through Conductor](../../conductor/cross-app-communication.md#supported-operations-and-limitations) return `Error::NotSupportedThroughConductor`: managing queues, schedules and application versions, reading streams, external storage, debouncing, `fork_all`, the `timeout` and `replacement_children` of `ForkOptions`, and the `class_names`, `config_names`, `deduplication_ids` and `is_debounced` filters of `list_workflows`.

### Using a Client in a Workflow

When called from a workflow body, client operations such as `enqueue` and `send` run as steps of the calling workflow with either connection, under names such as `DBOSClient.enqueue`.
On replay, DBOS returns the recorded outcome of each completed step.
`retrieve_workflow` only creates a handle. Calling `status` or `result` on that handle records a step.
Calls made inside a step or outside a workflow are not recorded separately.

The client may be connected to another database, so a call and its checkpoint aren't written together: if the process crashes between the two, recovery makes the call again.
Most calls have the same effect when repeated. `enqueue` derives the new workflow's ID from the calling workflow's, and `send` an idempotency key from its step.
To make these calls safe to repeat too:

- **fork**: set [`Fork::forked_id`](./methods.md#fork), or a second workflow may be forked.
- **create_schedule**: use `apply_schedules`, which replaces a schedule that exists rather than failing.

These calls aren't recorded, so call them from a step:

- `trigger_schedule` and `backfill_schedule`, which are refused in a workflow body with `Error::InWorkflowBody`.
- `load_external_object`, likewise refused.
- `queue` and a [`DebouncerClient`](./methods.md#debouncerclient)'s `debounce`, which run again on recovery.

### close

```rust
pub async fn close(&self);
```

Close the database pool or Conductor connection shared by all clones of this client.

### app_name

```rust
pub fn app_name(&self) -> Option<&str>;
```

The application the client acts for, from `ClientConfig::app_name`.

### enqueue

```rust
pub fn enqueue<'a, P: Serialize, R, E>(&self, workflow: impl Into<QualifiedWorkflowName>, queue: &'a str, input: P) -> PendingStep<'a, WorkflowHandle<R, E>>;
pub fn enqueue_with<'a, P: Serialize, R, E>(&self, workflow: impl Into<QualifiedWorkflowName>, input: P, options: EnqueueOptions<'a>) -> PendingStep<'a, WorkflowHandle<R, E>>;
pub fn enqueue_portable<'a, R, E>(&self, workflow: impl Into<QualifiedWorkflowName>, args: PortableWorkflowArgs, options: EnqueueOptions<'a>) -> PendingStep<'a, WorkflowHandle<R, E>>;
```

Enqueue a workflow by name, with [`EnqueueOptions`](./queues.md#enqueueoptions).
Whichever executor has the workflow dequeues it.
To enqueue a workflow written in another language, set `serialization: SerializationFormat::Portable`; see [portable workflows](../../explanations/portable-workflows.md).

```rust
let options = EnqueueOptions {
    workflow_id: Some("order-123"),
    ..EnqueueOptions::new("orders")
};
let handle: WorkflowHandle<String> = client.enqueue_with("process_order", "order-123", options).await?;
```

### retrieve_workflow and workflow_status

```rust
pub fn retrieve_workflow<R, E>(&self, workflow_id: &str) -> WorkflowHandle<R, E>;
pub fn workflow_status<'a>(&self, workflow_id: &'a str) -> PendingStep<'a, Option<WorkflowStatus>>;
```

A handle to a workflow by ID, and a workflow's current [`WorkflowStatus`](./workflows-steps.md#workflowstatus), without its input, output and error (`None` if there's no such workflow).

### Messages, events and streams

```rust
pub fn send<T: Serialize>(&self, destination_id: &str, message: &T) -> PendingStep<'static, ()>;
pub fn send_with<T: Serialize>(&self, message: SendMessage<'_, T>, options: SendOptions) -> PendingStep<'static, ()>;
pub fn send_bulk<T: Serialize>(&self, messages: &[SendMessage<'_, T>]) -> PendingStep<'static, ()>;
pub fn send_bulk_with<T: Serialize>(&self, messages: &[SendMessage<'_, T>], options: SendOptions) -> PendingStep<'static, ()>;
pub fn get_event<'a, T: DeserializeOwned>(&self, workflow_id: &'a str, key: &'a str, timeout: Duration) -> PendingStep<'a, Option<T>>;
pub fn read_stream<T: DeserializeOwned>(&self, workflow_id: &str, key: &str, options: ReadStreamOptions) -> StreamReader<T>;
pub fn read_stream_from<T: DeserializeOwned>(&self, workflow_id: &str, key: &str, offset: i32, options: ReadStreamOptions) -> StreamReader<T>;
pub fn read_stream_value<'a, T: DeserializeOwned>(&self, workflow_id: &'a str, key: &'a str, offset: i32, options: ReadStreamOptions) -> PendingStep<'a, T>;
```

As [on `DBOS`](./methods.md#messages).
When sending from a workflow body, the client derives an idempotency key from the step if you omit it. Outside a workflow body, supply the same `idempotency_key` on each retry to prevent duplicate delivery.
A client encodes messages with its own configured serializer.

### Waiting for workflows

```rust
pub fn select_workflow<'a>(&self, workflow_ids: &'a [&'a str]) -> PendingStep<'a, String>;
pub fn join_workflows<'a>(&self, workflow_ids: &'a [&'a str]) -> PendingStep<'a, ()>;
```

Wait for the first of several workflows to finish, returning its ID, or for all of them.

### Workflow management

```rust
pub fn list_workflows<'a>(&self, filter: &'a WorkflowFilter<'a>) -> PendingStep<'a, Vec<WorkflowStatus>>;
pub fn list_workflow_steps<'a>(&self, workflow_id: &'a str) -> PendingStep<'a, Vec<StepRecord>>;
pub fn list_workflow_steps_with<'a>(&self, workflow_id: &'a str, options: ListWorkflowStepsOptions) -> PendingStep<'a, Vec<StepRecord>>;
pub fn cancel<'a>(&self, workflow_id: &'a str) -> PendingStep<'a, ()>;
pub fn cancel_all<'a>(&self, workflow_ids: &'a [&'a str], children: Children) -> PendingStep<'a, Vec<String>>;
pub fn resume<'a, R, E>(&self, workflow_id: &'a str) -> PendingStep<'a, WorkflowHandle<R, E>>;
pub fn resume_with<'a, R, E>(&self, workflow_id: &'a str, options: ResumeOptions<'a>) -> PendingStep<'a, WorkflowHandle<R, E>>;
pub fn resume_all<'a, R, E>(&self, workflow_ids: &'a [&'a str], options: ResumeOptions<'a>) -> PendingStep<'a, Vec<WorkflowHandle<R, E>>>;
pub fn fork<'a, R, E>(&self, workflow_id: &'a str, start_step: i32) -> PendingStep<'a, WorkflowHandle<R, E>>;
pub fn fork_with<'a, R, E>(&self, fork: Fork<'a>, options: ForkOptions<'a>) -> PendingStep<'a, WorkflowHandle<R, E>>;
pub fn fork_all<'a, R, E>(&self, forks: &'a [Fork<'a>], options: ForkOptions<'a>) -> PendingStep<'a, Vec<WorkflowHandle<R, E>>>;
pub fn rewind<'a, R, E>(&self, workflow_id: &'a str) -> PendingStep<'a, WorkflowHandle<R, E>>;
pub fn rewind_with<'a, R, E>(&self, workflow_id: &'a str, options: RewindOptions<'a>) -> PendingStep<'a, WorkflowHandle<R, E>>;
pub fn delete<'a>(&self, workflow_id: &'a str) -> PendingStep<'a, ()>;
pub fn delete_all<'a>(&self, workflow_ids: &'a [&'a str], children: Children) -> PendingStep<'a, u64>;
pub fn set_workflow_delay<'a>(&self, workflow_id: &'a str, delay: WorkflowDelay) -> PendingStep<'a, ()>;
pub fn update_workflow_attributes<'a>(&self, workflow_id: &'a str, attributes: Option<&serde_json::Map<String, serde_json::Value>>) -> PendingStep<'a, ()>;
pub fn merge_workflow_attributes<'a>(&self, workflow_id: &'a str, attributes: &serde_json::Map<String, serde_json::Value>) -> PendingStep<'a, ()>;
```

As [on `DBOS`](./methods.md#workflow-management).
A client with no `app_name` lists every application's workflows.
Through Conductor, `cancel_all` and `delete_all` report the workflows you named, whether or not each one changed.

### External storage

```rust
pub fn store_external_object<V: ExternalObject>(&self, owner: &str, value: V) -> PendingStep<'static, ExternalObjectRef<V::Stored>>;
pub fn store_external_object_with<V: ExternalObject>(&self, owner: &str, value: V, options: ClientStoreExternalObjectOptions) -> PendingStep<'static, ExternalObjectRef<V::Stored>>;
pub async fn load_external_object<T: Loadable + ?Sized>(&self, object: &ExternalObjectRef<T>) -> dbos::Result<T::Value>;
pub async fn load_external_object_with<T: Loadable + ?Sized>(&self, object: &ExternalObjectRef<T>, options: LoadExternalObjectOptions) -> dbos::Result<T::Value>;
```

Store an object for the workflow whose ID is `owner`, which doesn't have to exist yet, or load one.
Set `external_stores` and `enterprise` on [`ClientDatabase`](./configuration.md#clientconnectiondatabase) to the same stores as the application.
[`ClientStoreExternalObjectOptions`](https://docs.rs/dbos/latest/dbos/struct.ClientStoreExternalObjectOptions.html) has `key`, `store_id` and `serialization`, as [on `DBOS`](./methods.md#store_external_object).
See [storing objects outside a workflow](../tutorials/external-storage.md#storing-objects-outside-a-workflow).

### Queues

```rust
pub fn register_queue<'a>(&self, name: &'a str, options: QueueOptions, on_conflict: QueueConflict) -> PendingStep<'a, Queue>;
pub async fn queue(&self, name: &str) -> dbos::Result<Option<Queue>>;
pub fn list_queues(&self) -> PendingStep<'_, Vec<Queue>>;
pub fn update_queue<'a>(&self, name: &'a str, change: QueueChange) -> PendingStep<'a, Queue>;
pub fn delete_queue<'a>(&self, name: &'a str) -> PendingStep<'a, ()>;
```

As [on `DBOS`](./queues.md#managing-queues). `register_queue` can't use `QueueConflict::UpdateIfLatestVersion`, since a client has no version; it returns `Error::Config`.

### Schedules

```rust
pub fn create_schedule<'a>(&self, spec: &'a ScheduleSpec) -> PendingStep<'a, ()>;
pub fn apply_schedules<'a>(&self, specs: &'a [ScheduleSpec]) -> PendingStep<'a, ()>;
pub fn list_schedules<'a>(&self, filter: &'a ScheduleFilter<'a>) -> PendingStep<'a, Vec<Schedule>>;
pub fn get_schedule<'a>(&self, name: &'a str) -> PendingStep<'a, Option<Schedule>>;
pub fn update_schedule<'a>(&self, name: &'a str, change: &'a ScheduleChange<'a>) -> PendingStep<'a, ()>;
pub fn pause_schedule<'a>(&self, name: &'a str) -> PendingStep<'a, ()>;
pub fn resume_schedule<'a>(&self, name: &'a str) -> PendingStep<'a, ()>;
pub fn delete_schedule<'a>(&self, name: &'a str) -> PendingStep<'a, ()>;
pub fn backfill_schedule<'a, R, E>(&self, name: &'a str, start: SystemTime, end: SystemTime) -> PendingStep<'a, Vec<WorkflowHandle<R, E>>>;
pub fn trigger_schedule<'a, R, E>(&self, name: &'a str) -> PendingStep<'a, WorkflowHandle<R, E>>;
```

As [on `DBOS`](./methods.md#schedules).
Build a spec with [`ScheduleSpec::for_workflow`](./methods.md#schedulespec), which names the workflow.
A client with no `app_name` and a spec with none writes an unclaimed schedule, which every application sharing the database fires.

### Application versions

```rust
pub fn list_app_versions(&self) -> PendingStep<'_, Vec<VersionInfo>>;
pub fn latest_app_version(&self) -> PendingStep<'_, Option<VersionInfo>>;
pub fn set_latest_app_version<'a>(&self, version_name: &'a str) -> PendingStep<'a, ()>;
pub fn set_latest_app_version_for<'a>(&self, version_name: &'a str, app_name: &'a str) -> PendingStep<'a, ()>;
```

The application versions that have registered, newest first, and the latest one, which an enqueue naming no version runs on.
`set_latest_app_version` promotes a version to latest; promoting an older one is a rollback.
A client named for an application sees and promotes that application's versions; `set_latest_app_version_for` names the application explicitly.
`DBOS` has the same methods, for its own application.
A [`VersionInfo`](https://docs.rs/dbos/latest/dbos/sysdb/types/struct.VersionInfo.html) has `app_name`, `version_id`, `version_name`, `version_timestamp` and `created_at`.

### DebouncerClient

See [`DebouncerClient`](./methods.md#debouncerclient).
