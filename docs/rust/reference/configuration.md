---
sidebar_position: 10
title: Configuration
title_meta: DBOS Rust Configuration Reference
description: Configuration reference for DBOS in Rust, covering the Config and ClientConfig structs, environment variables, and DBOS Conductor settings.
---

A DBOS application is configured with a [`Config`](https://docs.rs/dbos/latest/dbos/struct.Config.html), and a client with a [`ClientConfig`](https://docs.rs/dbos/latest/dbos/struct.ClientConfig.html).
Both are plain structs: list the fields you want to set, and take the rest from `new` or `from_env` with struct update syntax (`..`).

```rust
let config = dbos::Config {
    app_version: Some(env!("CARGO_PKG_VERSION").to_owned()),
    max_connections: 20,
    ..dbos::Config::from_env("my-app")
};
let dbos = dbos::DBOS::new(config);
```

## Config

[`Config::new(app_name, database_url)`](https://docs.rs/dbos/latest/dbos/struct.Config.html#method.new) builds a configuration with the defaults below.
[`Config::from_env(app_name)`](https://docs.rs/dbos/latest/dbos/struct.Config.html#method.from_env) does the same, taking the database URL from the `DBOS_SYSTEM_DATABASE_URL` environment variable; if it's unset, the URL is left empty and `launch` reports it.

| Field | Default | Description |
|---|---|---|
| [`app_name`](https://docs.rs/dbos/latest/dbos/struct.Config.html#structfield.app_name) | *(required)* | The application's name. It identifies the application's rows among those sharing the system database: 3 to 256 lowercase letters, digits, dashes and underscores. |
| [`database_url`](https://docs.rs/dbos/latest/dbos/struct.Config.html#structfield.database_url) | *(required)* | The system database's Postgres connection URL. DBOS creates the database if it doesn't exist. |
| [`app_version`](https://docs.rs/dbos/latest/dbos/struct.Config.html#structfield.app_version) | `None` | The application version. Recovery resumes only the workflows started on the running version. DBOS doesn't compute one: if this is `None`, `launch` takes `DBOS__APPVERSION`, and fails if that is unset too. See [versioning](../tutorials/upgrading-workflows.md#versioning). |
| [`executor_id`](https://docs.rs/dbos/latest/dbos/struct.Config.html#structfield.executor_id) | `None` | This process's ID among the executors sharing the database. If `None`, `DBOS__VMID`, then `"local"`. With a `conductor_key`, each launch generates a unique ID instead. |
| [`max_connections`](https://docs.rs/dbos/latest/dbos/struct.Config.html#structfield.max_connections) | `10` | The connection pool's size. At least 3, or 5 with a `conductor_key`; one less with `use_listen_notify` off. `launch` refuses a smaller pool. |
| [`schema`](https://docs.rs/dbos/latest/dbos/struct.Config.html#structfield.schema) | `"dbos"` | The Postgres schema that holds the DBOS tables. Every application sharing the database must use the same one. |
| [`migrate`](https://docs.rs/dbos/latest/dbos/struct.Config.html#structfield.migrate) | `true` | Whether `launch` creates and migrates the DBOS tables. Turn it off when a deployment step migrates the database, for example with [`dbosctl sysdb migrate`](../../conductor/reference/dbosctl.md). |
| [`serializer`](https://docs.rs/dbos/latest/dbos/struct.Config.html#structfield.serializer) | `rust_serde` | How payloads are encoded by default. See [serialization](../tutorials/serialization.md). |
| [`use_listen_notify`](https://docs.rs/dbos/latest/dbos/struct.Config.html#structfield.use_listen_notify) | `true` | Whether to wake waiting calls (`recv`, `get_event`, stream reads) with Postgres `LISTEN`/`NOTIFY` rather than polling alone. Queues are always polled. CockroachDB has no `LISTEN`/`NOTIFY`, so DBOS polls there whatever this says. Set it the same way in every process that shares the database. |
| [`listen_queues`](https://docs.rs/dbos/latest/dbos/struct.Config.html#structfield.listen_queues) | `None` | The queues this process dequeues from; `None` is all of them, and `Some(vec![])` none of them. DBOS's internal queue, where recovered, resumed, forked and rewound workflows run if they aren't on a queue of their own, is always dequeued. See [listening to specific queues](../tutorials/queue-tutorial.md#listening-to-specific-queues). |
| [`polling_concurrency`](https://docs.rs/dbos/latest/dbos/struct.Config.html#structfield.polling_concurrency) | half the pool | How many polling reads may run at once. A [`PollingConcurrency`](https://docs.rs/dbos/latest/dbos/sysdb/types/enum.PollingConcurrency.html): `Default`, `Unlimited` or `AtMost(n)`. |
| [`outcome_poll_interval`](https://docs.rs/dbos/latest/dbos/struct.Config.html#structfield.outcome_poll_interval) | 1 second | How often a caller waiting on a workflow another process runs checks whether it has finished. Zero is refused. |
| [`notification_coalesce`](https://docs.rs/dbos/latest/dbos/struct.Config.html#structfield.notification_coalesce) | 10 milliseconds | How long a write waits for others before DBOS sends a wakeup for it. Zero turns coalescing off. |
| [`idle_transaction_timeout`](https://docs.rs/dbos/latest/dbos/struct.Config.html#structfield.idle_transaction_timeout) | 60 seconds | How long a system-database connection may sit idle in an open transaction before Postgres ends its session. An [`IdleTransactionTimeout`](https://docs.rs/dbos/latest/dbos/sysdb/types/enum.IdleTransactionTimeout.html): `Default`, `ServerSetting` or `After(duration)`. |
| [`scheduler_polling_interval`](https://docs.rs/dbos/latest/dbos/struct.Config.html#structfield.scheduler_polling_interval) | 30 seconds | How often the scheduler re-reads the schedules table. For the first minute after launch it looks every second. Zero is refused. |

`Config`'s `Debug` output masks the database password and the DBOS keys.

### Conductor Settings

These fields connect your application to [DBOS Conductor](../../conductor/overview.md).
Connecting requires the [`dbos-enterprise`](../../enterprise-extensions.md#installation) crate, registered in `enterprise`.

| Field | Default | Description |
|---|---|---|
| [`conductor_key`](https://docs.rs/dbos/latest/dbos/struct.Config.html#structfield.conductor_key) | `None` | A [Conductor API key](../../conductor/permissions.md#api-keys). If set, `launch` connects to Conductor, and Conductor rather than `launch` [recovers workflows](../../conductor/distributed-recovery.md). |
| [`conductor_url`](https://docs.rs/dbos/latest/dbos/struct.Config.html#structfield.conductor_url) | `None` | The WebSocket URL of a [self-hosted Conductor](../../conductor/self-hosting/hosting-conductor.md). `None` is DBOS-hosted Conductor. |
| [`conductor_executor_metadata`](https://docs.rs/dbos/latest/dbos/struct.Config.html#structfield.conductor_executor_metadata) | `None` | A JSON map, such as a region or instance type, shown with this executor on the DBOS Console. |
| [`conductor_metadata_only_mode`](https://docs.rs/dbos/latest/dbos/struct.Config.html#structfield.conductor_metadata_only_mode) | `false` | Send Conductor only metadata: no inputs, outputs, error messages, events, messages or stream values. See [metadata-only mode](../../conductor/overview.md#metadata-only-mode). |

### DBOS Enterprise Extensions Settings

These fields turn on features of the [DBOS Enterprise Extensions](../../enterprise-extensions.md).
To use them, add the `dbos-enterprise` crate at exactly the same version as `dbos` and register it in `enterprise`:

```rust
let config = dbos::Config {
    enterprise: Some(dbos_enterprise::enterprise()),
    conductor_key: Some(std::env::var("DBOS_CONDUCTOR_KEY")?),
    app_version: Some(env!("CARGO_PKG_VERSION").to_owned()),
    suspend_mode: true,
    ..dbos::Config::from_env("my-app")
};
```

| Field | Default | Description |
|---|---|---|
| [`enterprise`](https://docs.rs/dbos/latest/dbos/struct.Config.html#structfield.enterprise) | `None` | The DBOS Enterprise Extensions: `Some(dbos_enterprise::enterprise())`. Required by `conductor_key` and by every field below. |
| [`transact_enterprise_key`](https://docs.rs/dbos/latest/dbos/struct.Config.html#structfield.transact_enterprise_key) | `None` | A DBOS key that unlocks these features without connecting to Conductor, for [development and testing](../../enterprise-extensions.md#testing-without-a-dbos-conductor-connection). `None` uses `conductor_key`. |
| [`suspend_mode`](https://docs.rs/dbos/latest/dbos/struct.Config.html#structfield.suspend_mode) | `false` | Allow workflows to [suspend](../tutorials/workflow-tutorial.md#suspending-workflows) while they wait. Set it the same way in every executor. |
| [`auto_upgrade`](https://docs.rs/dbos/latest/dbos/struct.Config.html#structfield.auto_upgrade) | `false` | [Move workflows](../tutorials/upgrading-workflows.md#auto-upgrading-workflows) from older application versions to the latest one. A workflow can override it when [registered](./workflows-steps.md#register_workflow_with). |
| [`auto_upgrade_interval`](https://docs.rs/dbos/latest/dbos/struct.Config.html#structfield.auto_upgrade_interval) | `None` (30 seconds) | How often to look for workflows to upgrade. Zero is refused. |
| [`auto_upgrade_grace_period`](https://docs.rs/dbos/latest/dbos/struct.Config.html#structfield.auto_upgrade_grace_period) | zero | How long a version must have been the latest before `PENDING` workflows of older versions are moved to it. |
| [`external_stores`](https://docs.rs/dbos/latest/dbos/struct.Config.html#structfield.external_stores) | none | The stores that hold [external objects](../tutorials/external-storage.md). |

`launch` asks Conductor whether your key is entitled to the features you turn on.
It fails with `Error::Config` if `enterprise` or the key is missing, and with `Error::Entitlement` if your plan doesn't include a feature, or a self-hosted Conductor can't be reached.

## Environment Variables

| Variable | Read by | Description |
|---|---|---|
| `DBOS_SYSTEM_DATABASE_URL` | `Config::from_env`, `ClientConfig::from_env` | The system database URL. |
| `DBOS__APPVERSION` | `launch` | The application version, when `app_version` is `None`. |
| `DBOS__VMID` | `launch` | The executor ID, when `executor_id` is `None`. |
| `PGUSER`, `PGPASSWORD`, and the other libpq variables | the Postgres driver | Fill in whatever the connection URL leaves out. |

DBOS doesn't read its keys from the environment: read them yourself and set `conductor_key` or `transact_enterprise_key`.

DBOS logs through [`tracing`](https://docs.rs/tracing), so its log level is whatever your subscriber sets, for example with `RUST_LOG` and `tracing_subscriber::EnvFilter`.

## ClientConfig

[`Client::connect`](./client.md#connect) takes a `ClientConfig`. Its `connection` field selects one of two ways to reach the application:

| Constructor | `ClientConnection` variant |
|---|---|
| `ClientConfig::new(database_url)` or `ClientConfig::from_env()` | `Database(ClientDatabase)` |
| `ClientConfig::conductor(key, app_name, dbos_enterprise::enterprise())` | `Conductor(ClientConductor)` |

Both connections use the following fields on `ClientConfig`.

| Field | Default | Description |
|---|---|---|
| `app_name` | `None` for database clients | Required for Conductor. For database clients, sets the owner of new workflows and scopes searches to that application. With `None`, the client writes unclaimed rows and reads across all applications. Set it whenever applications share a database. |
| `serializer` | `rust_serde` | How the client encodes payloads. If the application uses a custom serializer, configure the same one here. |
| `outcome_poll_interval` | 1 second | How often to check whether a workflow has finished while waiting for its result. |

### ClientConnection::Database

`ClientConfig::new(url)` builds a `ClientDatabase` with the supplied URL.
`ClientConfig::from_env()` reads only `DBOS_SYSTEM_DATABASE_URL` and leaves `app_name` unset.
The following settings belong to `ClientDatabase`.

| Field | Default | Description |
|---|---|---|
| `url` | *(required)* | The system database's connection URL. |
| `max_connections` | `5` | The connection pool's size. At least 1, or 2 with `use_listen_notify` on. `connect` refuses a smaller pool. |
| `schema` | `"dbos"` | Must match the application's schema. |
| `use_listen_notify` | `false` | Wake event waits and stream reads with Postgres `LISTEN`/`NOTIFY`. Enable only if the executors send notifications. Workflow result waits always poll. |
| `polling_concurrency`, `notification_coalesce`, `idle_transaction_timeout` | As for [`Config`](#config) | Control polling, notification batching, and idle transactions. |
| `external_stores`, `enterprise` | No stores, `None` | The application's [external stores](../tutorials/external-storage.md#storing-objects-outside-a-workflow). Set `enterprise` to `Some(dbos_enterprise::enterprise())` when configuring external stores. |

### ClientConnection::Conductor

`ClientConfig::conductor` sets `app_name` to the registered application name and builds a `ClientConductor` with the following fields.
See [Connecting Through Conductor](./client.md#connecting-through-conductor) for a complete example.

| Field | Default | Description |
|---|---|---|
| `key` | *(required)* | An API key with `application.read` and `application.write` permissions on the target application. |
| `enterprise` | *(required)* | Pass `dbos_enterprise::enterprise()` from the `dbos-enterprise` crate. |
| `url` | `None` | Uses DBOS-hosted Conductor by default. For self-hosted Conductor, set this to `Some(url)` with your WebSocket URL. |
