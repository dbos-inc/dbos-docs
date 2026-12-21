---
sidebar_position: 20
title: DBOS Lifecycle
title_meta: DBOS Lifecycle API Reference for Rust
description: API reference for creating, launching, and shutting down a DBOS instance in Rust, registering workflows, and recovering interrupted ones.
toc_max_heading_level: 3
---

A [`DBOS`](https://docs.rs/dbos/latest/dbos/struct.DBOS.html) instance is your application's handle to DBOS.
It is cheap to clone (an `Arc` inside): a clone is another handle to the same instance, so clone it into whatever holds your application's state.

```rust
let config = dbos::Config {
    app_version: Some(env!("CARGO_PKG_VERSION").to_owned()),
    ..dbos::Config::from_env("my-app")
};
let dbos = dbos::DBOS::new(config);

let workflow = dbos.register_workflow("workflow", workflow)?; // before launch
dbos.launch().await?;
// ... run the application ...
dbos.shutdown().await;
```

### DBOS::new

```rust
pub fn new(config: Config) -> DBOS;
```

Create an instance from a [`Config`](./configuration.md). It connects to nothing until `launch`.

### register_workflow

Register workflows before launch; see [`register_workflow`](./workflows-steps.md#register_workflow).

### launch

```rust
pub async fn launch(&self) -> dbos::Result<()>;
```

Start the instance:

1. Check the configuration, and resolve the application's identity: its name, its version (from `Config::app_version` or `DBOS__APPVERSION`; launch fails if neither gives one), and its executor ID. If a [DBOS Enterprise Extensions](./configuration.md#dbos-enterprise-extensions-settings) feature is on, check that your key is entitled to it.
2. Connect to the system database, creating the database if it doesn't exist.
3. Create and migrate the DBOS tables, unless `Config::migrate` is off.
4. Register the application version.
5. Recover the workflows left `PENDING` under this executor's ID and this application version, by a previous run. With a `conductor_key`, Conductor recovers them instead.
6. Start the background tasks: queue polling, the scheduler, the periodic jobs that time out workflows, release delayed ones and wake suspended ones, and the connection to Conductor, if there is one.

The periodic jobs run in one process at a time for each application version, whichever holds a lock in the database, so every process keeps a connection for it.
A `max_connections` too small for the background tasks is refused with `Error::Config` before connecting; see [`max_connections`](./configuration.md#config).

Launching an instance that is already launched logs a warning and does nothing.
DBOS logs `DBOS launched` through `tracing`.

### shutdown

```rust
pub async fn shutdown(&self);
```

Stop the background tasks and the workflows running in this process, and close the connection pool.
The workflows it stops aren't marked failed: they stay `PENDING` and are recovered from their last recorded step on the next launch.
An instance can be launched again after shutting down.

### shutdown_with

```rust
pub async fn shutdown_with(&self, options: ShutdownOptions);

pub struct ShutdownOptions {
    pub workflow_completion_timeout: Duration,
}
```

[`shutdown`](#shutdown), first waiting up to `workflow_completion_timeout` (default: zero, no wait) for the workflows running in this process to finish.
The timeout trades shutdown time for work redone, never for work lost.

```rust
dbos.shutdown_with(dbos::ShutdownOptions {
    workflow_completion_timeout: Duration::from_secs(30),
}).await;
```

### recover_workflows

```rust
pub async fn recover_workflows(&self, executor_ids: &[&str]) -> dbos::Result<Vec<String>>;
```

Re-enqueue the `PENDING` workflows of executors that have stopped, and return their IDs.
Workflows of every application version are re-enqueued, and each is dequeued by an executor running its own version.
Call it only for executors that are no longer running: a workflow taken from a live executor starts again elsewhere.
You don't need it if your application is connected to [Conductor](../../conductor/distributed-recovery.md), which recovers workflows automatically.
Refused inside a workflow with `Error::InsideWorkflow`.

### set_alert_handler

```rust
pub fn set_alert_handler<F, Fut>(&self, handler: F) -> dbos::Result<()>
where
    F: Fn(Alert) -> Fut + Send + Sync + 'static,
    Fut: Future<Output = Result<(), Box<dyn std::error::Error + Send + Sync>>> + Send + 'static;
```

Register the function that receives [Conductor alerts](../../conductor/alerting.md).
Call it before `launch`, at most once: after launch it returns `Error::AlreadyLaunched`, and a second handler is refused with `Error::Config`.
With no handler, alerts are logged.

An [`Alert`](https://docs.rs/dbos/latest/dbos/struct.Alert.html) has `name` (the type of the alert rule), `message` and `metadata`, a map of strings.
The handler is called for one alert at a time, so keep it short.
If it returns an error or panics, Conductor delivers the alert to another executor.
Don't capture the `DBOS` instance in it; to start a workflow from a handler, capture the workflow's `WorkflowRef`.

```rust
dbos.set_alert_handler(|alert: dbos::Alert| async move {
    tracing::warn!("Alert received: {} - {}", alert.name, alert.message);
    Ok(())
})?;
```

### is_launched

```rust
pub fn is_launched(&self) -> bool;
```

Whether the instance is launched.

### config

```rust
pub fn config(&self) -> &Config;
```

The instance's configuration.

### executor_id, app_version and app_id

```rust
pub fn executor_id(&self) -> dbos::Result<String>;
pub fn app_version(&self) -> dbos::Result<String>;
pub fn app_id(&self) -> dbos::Result<String>;
```

The identity `launch` resolved from the configuration and the environment. Each returns `Error::NotLaunched` before launch.

## Panics

A panic in a workflow body, or in a step it runs, doesn't crash the process.
DBOS logs it with the workflow's ID, and the workflow ends with status `ERROR` and the error `Error::WorkflowPanic`.
If you build with `panic = "abort"`, the process ends instead, and the workflow is recovered as after any crash.
