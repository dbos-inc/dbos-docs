---
sidebar_position: 10
title: DBOS Lifecycle
title_meta: DBOS Lifecycle API Reference for TypeScript
description: API reference for the DBOS lifecycle in TypeScript, including how to configure, launch, migrate, and shut down a DBOS application.
pagination_prev: null
---

The DBOS class is a singleton&mdash;it must be configured and launched exactly once in a program's lifetime, before running any DBOS workflows.
Here, we document its lifecycle.
Other methods and variables are documented [here](./methods.md).

### DBOS.setConfig

```typescript
DBOS.setConfig(
    config: DBOSConfig
)
```

Configure DBOS.
Must be called before [`DBOS.launch`](#dboslaunch), which throws a `DBOSInitializationError` if no configuration, or no application `name`, was provided.
Configuration is documented [here](./configuration.md).

**Parameters:**
- **config**: Configuration parameters for DBOS. See the [configuration docs](./configuration.md).

### DBOS.launch

```typescript
DBOS.launch(
    options?: DBOSLaunchOptions
): Promise<void>
```

```typescript
interface DBOSLaunchOptions {
  conductorKey?: string;
  conductorURL?: string;
  conductorExecutorMetadata?: Record<string, unknown>;
  conductorMetadataOnlyMode?: boolean;
}
```

Launch DBOS, initializing database connections and starting queues and scheduled workflows.
Should be called after all workflows and steps are registered.
**You should not call a DBOS function until after DBOS is launched.**

For example, here is one way to launch DBOS in an app:

```typescript
async function main() {
  // Configure DBOS
  DBOS.setConfig({
    "name": "dbos-node-toolbox",
    "applicationVersion": "0.1.0",
    "systemDatabaseUrl": process.env.DBOS_SYSTEM_DATABASE_URL,
  });
  // Launch DBOS
  await DBOS.launch();
}

main().catch(console.log);
```

**Parameters:**
- **conductorKey**: An API key for [DBOS Conductor](../../conductor/overview.md). If provided, application connects to Conductor. API keys can be created from the [DBOS Console](https://console.dbos.dev). Connecting to Conductor requires the `@dbos-inc/dbos-enterprise` package, at the same minor version as `@dbos-inc/dbos-sdk`.
- **conductorURL**: The URL of the Conductor service to connect to. Only set if you are self-hosting Conductor.
- **conductorExecutorMetadata**: A JSON-serializable dictionary of metadata to associate with this executor. This metadata is sent to Conductor and displayed on the dashboard, making it easier to identify executors (e.g., by region, instance type, or deployment environment).
- **conductorMetadataOnlyMode**: If `true`, this process sends only workflow metadata to Conductor, never workflow data (inputs, outputs, errors, step outputs, events, messages, streams, or schedule context), regardless of the [metadata-only mode](../../conductor/overview.md#metadata-only-mode) setting in the Conductor console. Defaults to `false`.

### DBOS.shutdown

```typescript
DBOS.shutdown(
  options?: {
    deregister?: boolean;
    workflowCompletionTimeoutMS?: number;
  }
): Promise<void>
```

Shut down DBOS, stopping background processing (such as queue dispatch, schedules, and event receivers) and closing database connections.
Shutdown does not wait for workflows still running in this process to complete unless `workflowCompletionTimeoutMS` is set.

Workflows still running after `shutdown` will likely not be able to continue, because they rely on DBOS resources such as the system database.
Any errors they raise after `shutdown` are safe, as they are not durably persisted.
If your application has long-running workflows, we recommend shutting down your process shortly after calling `shutdown`; its workflows will safely recover from their last completed step.

After shutdown completes, DBOS can be re-configured and re-launched by calling `DBOS.setConfig` and `DBOS.launch` again.
This is useful for testing.

**Parameters:**
- **deregister**: If true, all current function, instance, data source, event receiver, and any other in-process registrations will be cleared, allowing a full set of replacement registrations to be made prior to the next `launch()`. Queues and schedules persisted in the system database are not affected. Useful for testing.
- **workflowCompletionTimeoutMS**: Wait this many milliseconds for workflows running in this process to complete before shutting down. Defaults to not waiting.

### DBOS.deactivateEventReceivers

```typescript
DBOS.deactivateEventReceivers(): Promise<void>
```

Stop bringing new work into this process by stopping queue dispatch and registered event receivers.
Workflows already running in this process keep running, and schedules keep firing so other processes can run their workflows.
Restart with [`DBOS.initEventReceivers`](#dbosiniteventreceivers).

Has no effect if receivers are already stopped.
Throws if DBOS is not launched or if called from within a workflow.

### DBOS.initEventReceivers

```typescript
DBOS.initEventReceivers(): Promise<void>
```

Restart queue dispatch and registered event receivers after [`DBOS.deactivateEventReceivers`](#dbosdeactivateeventreceivers).

Has no effect if receivers are already running.
Throws if DBOS is not launched or if called from within a workflow.
If a receiver fails to start, stops any that did start and rethrows the error, so you can retry the call.

### DBOS.migrate

```typescript
DBOS.migrate(
  systemDatabaseUrl: string,
  options?: {
    schemaName?: string;
    applicationRole?: string;
    sharding?: boolean;
  }
): Promise<void>
```

Create or migrate the DBOS [system database](../../explanations/system-tables.md) without launching DBOS.
This is the programmatic equivalent of the [`npx dbos schema`](./cli.md#npx-dbos-schema) command.
Run it with a privileged database role (for example, as part of your deployment's migration step), then configure your application with [`runMigrations: false`](./configuration.md#database-connection-settings) so its role needs no DDL privileges.
May not be called from a workflow.

**Parameters:**
- **systemDatabaseUrl**: The system database to create or migrate. The database is created if it does not exist.
- **schemaName**: The Postgres schema containing the DBOS system tables. Defaults to `dbos`.
- **applicationRole**: A Postgres role to grant access to the DBOS system schema once it is migrated.
- **sharding**: Whether to create or migrate a [sharded system database](../tutorials/sharding.md).

**Example:**
```typescript
// In your migration script, run with a privileged role:
await DBOS.migrate(process.env.ADMIN_SYSTEM_DATABASE_URL!, { applicationRole: 'my_app_role' });
```

To migrate the tables used by [datasources](./datasource.md), use your datasource's [`initializeDBOSSchema`](./datasource.md#installing-the-dbos-schema) method.

### DBOS.logRegisteredEndpoints

```typescript
DBOS.logRegisteredEndpoints(): void
```

Logs all DBOS functions that are bound to endpoints, such as Kafka consumers and any other library event receivers.  This can be a useful diagnostic to call after DBOS is launched.