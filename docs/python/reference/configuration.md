---
sidebar_position: 15
title: Configuration
title_meta: DBOS Python Configuration Reference
description: Configuration reference for DBOS in Python, covering the Postgres database, DBOS Conductor, logging and tracing, schedulers, Kafka, and serialization.
---

## Configuring DBOS

To configure DBOS, pass a `DBOSConfig` object to its constructor.
For example:

```python
config: DBOSConfig = {
    "name": "dbos-example",
    "application_version": "0.1.0",
    "system_database_url": os.environ["DBOS_SYSTEM_DATABASE_URL"],
}
DBOS(config=config)
```

The `DBOSConfig` object has the following fields.
All fields except `name` are optional.

```python
class DBOSConfig(TypedDict):
    name: str
    application_version: Optional[str]
    executor_id: Optional[str]

    system_database_url: Optional[str]
    sys_db_pool_size: Optional[int]
    sys_db_polling_concurrency: Optional[int]
    db_engine_kwargs: Optional[Dict[str, Any]]
    dbos_system_schema: Optional[str]
    system_database_engine: Optional[sqlalchemy.Engine]
    use_listen_notify: Optional[bool]
    run_migrations: Optional[bool]
    notification_listener_polling_interval_sec: Optional[float]
    notification_coalesce_sec: Optional[float]
    observability_query_timeout_sec: Optional[float]
    sys_db_idle_transaction_timeout_sec: Optional[float]

    conductor_key: Optional[str]
    conductor_url: Optional[str]
    conductor_executor_metadata: Optional[Dict[str, Any]]
    conductor_metadata_only_mode: Optional[bool]

    transact_enterprise_key: Optional[str]
    auto_upgrade: Optional[bool]
    auto_upgrade_interval_sec: Optional[float]
    auto_upgrade_grace_sec: Optional[float]
    sharding: Optional[bool]
    suspend_mode: Optional[bool]
    external_stores: Optional[List[ExternalStore]]
    workflow_archive: Optional[WorkflowArchive]

    enable_otlp: Optional[bool]
    otlp_traces_endpoints: Optional[List[str]]
    otlp_logs_endpoints: Optional[List[str]]
    otlp_attributes: Optional[dict[str, str]]
    otel_attribute_format: Optional[Literal["legacy", "semconv"]]
    log_level: Optional[str]
    otlp_log_level: Optional[str]
    console_log_level: Optional[str]

    max_executor_threads: Optional[int]

    scheduler_polling_interval_sec: Optional[float]

    kafka_queue_polling_interval_sec: Optional[float]

    serializer: Optional[Serializer]
```

### Application Settings

- **name**: Your application's name.
It must be between 3 and 256 characters long and contain only lowercase letters, numbers, dashes, and underscores.
Multiple applications (potentially in different languages) may [share a system database](../../explanations/sharing-a-system-database.md), in which case each must have a distinct name: the name identifies which application owns each workflow, queue, schedule, and application version, and applications only run their own workflows.
If you rename an application, transfer ownership of its data with [`dbos rename-application`](./cli.md#dbos-rename-application).
- **application_version**: If using the [versioning](../tutorials/upgrading-workflows.md#versioning) strategy for safely upgrading workflow code, the code version for this application and its workflows.
- **executor_id**: A unique process ID used to identify the application instance in distributed environments. If using DBOS Conductor or Cloud, this is set automatically.


### Database Connection Settings

- **system_database_url**: A connection string to your system database.
This is the database in which DBOS stores workflow and step state; its schema is documented [here](../../explanations/system-tables.md).
This may be either Postgres or SQLite, though Postgres is recommended for production.
DBOS uses this connection string to create a [SQLAlchemy engine](https://docs.sqlalchemy.org/en/20/core/engines.html).
For Postgres, DBOS connects with the `psycopg` (version 3) driver, replacing any other driver specified in the connection string, unless you [use pg8000](#using-pg8000).
A valid connection string looks like:

```
postgresql://[username]:[password]@[hostname]:[port]/[database name]
```

Or with SQLite:

```
sqlite:///[path to database file]
```

:::info
Passwords in connection strings must be escaped (for example with [urllib](https://docs.python.org/3/library/urllib.parse.html#urllib.parse.quote)) if they contain special characters.
:::

If no connection string is provided, DBOS uses a SQLite database (with any dashes in the application name replaced by underscores, and an underscore prepended if the name starts with a digit):

```shell
sqlite:///[application_name].sqlite
```
- **sys_db_pool_size**: The size of the connection pool used for the [DBOS system database](../../explanations/system-tables). Defaults to 20.
- **sys_db_polling_concurrency**: The maximum number of database-backed polling reads from wait operations (such as [`get_result`](./contexts.md#get_result), [`recv`](./contexts.md#recv), [`get_event`](./contexts.md#get_event), and [`read_stream`](./contexts.md#read_stream)) that may run concurrently against the system database pool. This prevents high-fan-out polling from checking out every connection in the pool and starving control-plane operations (such as enqueue/dequeue, status writes, recovery, and cancellation). Defaults to half the `sys_db_pool_size` (minimum 1). Set to a non-positive value to disable the limit.
- **db_engine_kwargs**: A dictionary of additional keyword arguments passed to the SQLAlchemy [create_engine](https://docs.sqlalchemy.org/en/20/core/engines.html#sqlalchemy.create_engine) call. Can be used to customize connection pool settings, timeouts, and other engine parameters.
- **dbos_system_schema**: Postgres schema name for DBOS system tables. Defaults to `dbos`.
- **system_database_engine**: A custom SQLAlchemy engine to use to connect to your system database. If provided, DBOS will not create an engine but use this instead.
- **use_listen_notify**: Whether to use PostgreSQL LISTEN/NOTIFY (`True`) or polling (`False`) to await notifications and events. Defaults to `True`. Ignored in SQLite, which always uses polling.
On Postgres, this setting determines which notification triggers are created with the system database, so do not change it after the system database is first created.
- **run_migrations**: Whether to create and migrate the system database on launch. Defaults to `True`.
Set to `False` for a process that must not alter the schema, such as one whose database role cannot run DDL, or a deployment that migrates out of band with [`dbos migrate`](./cli.md#dbos-migrate) or [`DBOS.migrate`](./dbos-class.md#migrate).
Launch then verifies the schema instead of changing it: a system database whose DBOS tables are missing (including a SQLite file that does not exist) or behind the version this build of DBOS requires fails launch with a `DBOSInitializationError`, and a Postgres database that does not exist fails launch with a connection error.
A system database ahead of the required version is accepted, so a process with migrations disabled can run alongside newer peers.
- **notification_listener_polling_interval_sec**: Polling interval in seconds for the notification listener background process. Defaults to `1.0`; the minimum is `0.001`. Used when polling (when `use_listen_notify` is `False` or the system database is SQLite), and as the default `polling_interval_sec` of [`read_stream`](./contexts.md#read_stream) and [`read_stream_offset`](./contexts.md#read_stream_offset).
- **notification_coalesce_sec**: Interval in seconds at which DBOS batches and sends the LISTEN/NOTIFY notifications that wake readers of [events](./contexts.md#get_event) and [streams](./contexts.md#read_stream). This bounds how long a waiting reader may be delayed and caps the rate of notifying commits regardless of write throughput. Defaults to `0.01`; the minimum is `0.001`. Only used on Postgres when `use_listen_notify` is `True`.
- **observability_query_timeout_sec**: The statement timeout, in seconds, applied to observability queries (such as listing workflows, queued workflows, and workflow steps) on a Postgres system database, so a slow query on a large database does not hold resources indefinitely. A query that exceeds the timeout raises `DBOSQueryTimeoutError`. Defaults to 30 seconds. Set to zero or a negative value to disable the timeout.
- **sys_db_idle_transaction_timeout_sec**: The Postgres `idle_in_transaction_session_timeout`, in seconds, set on the system database connections DBOS creates. Defaults to 60 seconds.

#### Using pg8000

To connect to Postgres with the pure-Python [pg8000](https://github.com/tlocke/pg8000) driver instead of psycopg, install the `pg8000` extra and begin your connection strings with `postgresql+pg8000://` (or pass in a custom engine using `pg8000`):

```shell
pip install "dbos[pg8000]"
```

```
postgresql+pg8000://[username]:[password]@[hostname]:[port]/[database name]
```

`dbos` still depends on psycopg. To avoid installing psycopg at all, exclude it in your package manager, for example with uv's [`exclude-dependencies`](https://docs.astral.sh/uv/reference/settings/#exclude-dependencies) setting:

```toml
[tool.uv]
exclude-dependencies = ["psycopg", "psycopg-binary"]
```

Because pg8000 has no async API, an [`AsyncSQLAlchemyDatasource`](./datasources.md#asyncsqlalchemydatasource) always uses psycopg unless you pass it an engine for another async driver.

### Conductor Settings

- **conductor_key**: An API key for [DBOS Conductor](../../conductor/overview.md). If provided, application connects to Conductor. API keys can be created from the [DBOS Console](https://console.dbos.dev). Connecting to Conductor requires the `dbos-enterprise` package (`pip install "dbos[enterprise]"`).
- **conductor_url**: The URL of the Conductor service to connect to. Only set if you are self-hosting Conductor.
- **conductor_executor_metadata**: A JSON-serializable dictionary of metadata to associate with this executor. This metadata is sent to Conductor and displayed on the dashboard, making it easier to identify executors (e.g., by region, instance type, or deployment environment).
- **conductor_metadata_only_mode**: If `True`, this process sends only workflow metadata to Conductor, never workflow data (inputs, outputs, errors, step outputs, events, messages, streams, or schedule context), regardless of the [metadata-only mode](../../conductor/overview.md#metadata-only-mode) setting in the Conductor console. Defaults to `False`.


### DBOS Enterprise Extensions Settings {#dbos-transact-enterprise-settings}

All of the following settings require the [DBOS Enterprise Extensions](../../enterprise-extensions.md) package.

- **transact_enterprise_key**: A key that entitles this application to the [DBOS Enterprise Extensions](../../enterprise-extensions.md) without connecting to Conductor. **For development only**: in production, applications using the DBOS Enterprise Extensions should connect to Conductor by setting `conductor_key`. DBOS Enterprise Extensions keys are Conductor API keys, which can be created from the [DBOS Console](https://console.dbos.dev).
- **auto_upgrade**: If `True`, [auto-upgrade](../tutorials/upgrading-workflows.md#auto-upgrading-workflows) all workflows in this application, except those that set `auto_upgrade=False` in [`@DBOS.workflow`](./decorators.md#workflow). Defaults to `False`.
- **auto_upgrade_interval_sec**: How often, in seconds, to check for workflows to auto-upgrade. Defaults to 30 seconds.
- **auto_upgrade_grace_sec**: How long, in seconds, the latest application version must have been the latest before auto-upgrade moves `PENDING` workflows to it, giving processes running older versions time to complete them. `ENQUEUED`, `DELAYED`, and `SUSPENDED` workflows are moved without waiting. Defaults to 0.
- **sharding**: Whether to use a [sharded system database](../tutorials/sharding.md). Defaults to `False`.
- **suspend_mode**: Whether workflows can [suspend](../tutorials/workflow-tutorial.md#suspending-workflows) while waiting in [`DBOS.sleep`](./contexts.md#sleep) or [`DBOS.recv`](./contexts.md#recv). Defaults to `False`.
- **external_stores**: The stores for [external objects](../tutorials/external-storage.md). If there are several, each needs a unique store ID and [`DBOS.store_external_object`](./contexts.md#store_external_object) must specify one.
- **workflow_archive**: Where to [archive workflows](../tutorials/workflow-archiving.md) as they complete, such as a [`ParquetArchive`](../tutorials/workflow-archiving.md#parquetarchive). Retention then deletes only archived workflows. Not supported on a sharded system database or CockroachDB.

### Logging and Tracing Settings

- **enable_otlp**: Enable DBOS OpenTelemetry [tracing](../tutorials/logging-and-tracing.md), which makes DBOS create spans for all workflows and steps. To export those spans, either set `otlp_traces_endpoints`/`otlp_logs_endpoints` (DBOS runs its own built-in `TracerProvider`) or [register your own `TracerProvider`](../tutorials/logging-and-tracing.md#connecting-dbos-to-your-observability-provider) before launch and let your observability provider export them. Defaults to False.
- **otlp_traces_endpoints**: If using the built-in DBOS OpenTelemetry `TracerProvider`, a list of receivers to which to send traces.
- **otlp_logs_endpoints**: If using the built-in DBOS OpenTelemetry `TracerProvider`, a list of receivers to which to send logs.
- **otlp_attributes**: A set of attributes (key-value pairs) to apply to all OTLP-exported logs and traces.
- **otel_attribute_format**: Naming convention for DBOS-emitted span attributes. Defaults to `"legacy"`, which emits the original camelCase names (`operationUUID`, `executorID`, …) for backward compatibility. Set to `"semconv"` to emit OTel-style names under the `dbos.*` namespace (`dbos.operation.workflow_id`, `dbos.executor.id`, …), which follow the [OTel attribute naming spec](https://opentelemetry.io/docs/specs/semconv/general/attribute-naming/) and avoid colliding with attributes set by other instrumentation. The flag is process-wide; user-supplied `otlp_attributes` are passed through verbatim either way.
- **log_level**: Configure the [DBOS logger](../tutorials/logging-and-tracing#logging) severity. Defaults to `INFO`.
- **otlp_log_level**: Log level specifically for OTLP logging (if enabled). Must be no less severe than `log_level`. Defaults to the value of `log_level`.
- **console_log_level**: Log level specifically for console logging. Must be no less severe than `log_level`. Defaults to the value of `log_level`.

### Execution Settings

- **max_executor_threads**: The maximum number of threads in the executor thread pool used for running synchronous workflow and step functions. If unset, the pool is unbounded.

### Scheduler Settings

- **scheduler_polling_interval_sec**: Polling interval in seconds for the scheduler thread to detect new [workflow schedules](./contexts.md#workflow-schedules). Defaults to `30.0`.

### Kafka Settings

- **kafka_queue_polling_interval_sec**: Polling interval in seconds for the internal queues on which [Kafka consumer](../tutorials/kafka-integration.md) workflows run. Defaults to `1.0`; the minimum is `0.001`. Lowering it reduces the latency between a message being enqueued and its workflow starting, but requires more frequent database polling.

### Serialization Settings

- **serializer**: A custom serializer for the system database. See the [custom serialization reference](./contexts.md#custom-serialization) for details.

## DBOS Configuration File

Some tools in the DBOS ecosystem, including [DBOS Cloud](../../conductor/reference/dbos-cloud/deploying-to-cloud.md) and the [DBOS CLI](./cli.md), are configured by a `dbos-config.yaml` file.

You can create a `dbos-config.yaml` with default parameters with:

```shell
dbos init <app-name> --config
```

### Configuration File Fields

::::info
You can use environment variables for configuration values through the syntax `field: ${VALUE}`.
::::

Each `dbos-config.yaml` file has the following fields and sections:

- **name**: Your application's name. Must match the name supplied to the DBOS constructor.
- **language**: The application language. Must be set to `python` for Python applications.
- **system_database_url**: The connection string to your DBOS system database.
This connection string is used by the DBOS [CLI](cli.md).
It has the same format as the `system_database_url` you pass to the DBOS constructor.
- **runtimeConfig**:
  - **start**: (required only in DBOS Cloud) The command(s) with which to start your app. Called from [`dbos start`](../reference/cli.md#dbos-start), which is used to start your app in DBOS Cloud.
  - **setup**: Setup commands to run before your application is built in DBOS Cloud. Used only in DBOS Cloud. Documentation [here](../../conductor/reference/dbos-cloud/application-management.md#customizing-microvm-setup).

### Configuration Schema File

There is a schema file available for the DBOS configuration file schema [on GitHub](https://github.com/dbos-inc/dbos-transact-py/blob/main/dbos/dbos-config.schema.json).
This schema file can be used to provide an improved YAML editing experience for developer tools that leverage it.
For example, the Visual Studio Code [RedHat YAML extension](https://marketplace.visualstudio.com/items?itemName=redhat.vscode-yaml) provides tooltips, statement completion and real-time validation for editing DBOS config files.
This extension provides [multiple ways](https://github.com/redhat-developer/vscode-yaml#associating-schemas) to associate a YAML file with its schema.
The easiest is to simply add a comment with a link to the schema at the top of the config file:

```yaml
# yaml-language-server: $schema=https://raw.githubusercontent.com/dbos-inc/dbos-transact-py/main/dbos/dbos-config.schema.json
```
