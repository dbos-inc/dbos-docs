---
sidebar_position: 10
title: DBOS System Database
description: Reference for the Postgres tables where DBOS stores workflows, steps, queues, and schedules, plus the SQL functions for starting workflows from triggers.
---

DBOS records application execution history in several system tables.
These tables are located in your system database, whose location you configure when you launch your application.
A PostgreSQL system database also includes PL/pgSQL functions that you can call from stored procedures or triggers. 

## System Database Functions

:::info[Reminder]
PL/pgSQL functions can only be called from code running in the same database.
:::

:::info
Releases of DBOS Transact periodically update the system database functions, typically to add new parameters.
All changes are backwards-compatible.
Updates are applied by atomically dropping and recreating the functions.
 Therefore, it is not recommended to create database objects whose dependency on these functions [is tracked by Postgres](https://www.postgresql.org/docs/current/ddl-depend.html), such as views or SQL-standard-body (`BEGIN ATOMIC`) functions.
:::

### dbos.enqueue_workflow

```sql
CREATE FUNCTION dbos.enqueue_workflow(
    workflow_name TEXT,
    queue_name TEXT,
    positional_args JSON[] DEFAULT ARRAY[]::JSON[],
    named_args JSON DEFAULT '{}'::JSON,
    class_name TEXT DEFAULT NULL,
    config_name TEXT DEFAULT NULL,
    workflow_id TEXT DEFAULT NULL,
    app_version TEXT DEFAULT NULL,
    timeout_ms BIGINT DEFAULT NULL,
    deadline_epoch_ms BIGINT DEFAULT NULL,
    deduplication_id TEXT DEFAULT NULL,
    priority INTEGER DEFAULT NULL,
    queue_partition_key TEXT DEFAULT NULL,
    authenticated_user TEXT DEFAULT NULL,
    authenticated_roles TEXT DEFAULT NULL,
    delay_until_epoch_ms BIGINT DEFAULT NULL,
    application_name TEXT DEFAULT NULL,
    object_name TEXT DEFAULT NULL,
    object_id TEXT DEFAULT NULL
) RETURNS TEXT
```

PL/pgSQL function for enqueuing a workflow on a [durable queue](../architecture.md#durable-queues).

**Parameters:**
- `workflow_name`: The name of workflow to enqueue.
- `queue_name`: The durable queue on which to enqueue this workflow.
- `positional_args`: An array of positional parameters for the enqueued workflow. Must use [Portable JSON Format](portable-workflows.md#portable-json-format). Defaults to an empty array
- `named_args`: The named parameters (for languages that support them, like Python). Must use [Portable JSON Format](portable-workflows.md#portable-json-format) and be a JSON object. Defaults to an empty object (`{}`).
- `class_name`: The class name of workflow to enqueue. Defaults to null.
- `config_name`: The config name of workflow to enqueue. For languages that support it, this is usually exposed as workflow class instance name. Defaults to null.
- `workflow_id`: Specify the idempotency ID to assign to the enqueued workflow. If left undefined, a random UUID is generated.
- `app_version`: The version of your application that should process this workflow. If left undefined, it will be updated to the current version when the workflow is first dequeued by a process running the latest application version.
- `timeout_ms`: Set a timeout for the enqueued workflow. When the timeout expires, the workflow and all its children are cancelled. The timeout does not begin until the workflow is dequeued and starts execution. 
- `deadline_epoch_ms`: Set a deadline for the enqueued workflow. If the workflow is executing when the deadline arrives, the workflow and all its children are cancelled.
- `deduplication_id`: At any given time, only one workflow with a specific deduplication ID can be enqueued in the specified queue. If a workflow with a deduplication ID is currently enqueued, delayed, suspended, or actively executing (status ENQUEUED, DELAYED, SUSPENDED, or PENDING), subsequent workflow enqueue attempt with the same deduplication ID in the same queue will raise an exception.
- `priority`: The priority of the enqueued workflow in the specified queue. Workflows with the same priority are dequeued in FIFO (first in, first out) order. Priority values can range from 0 to 2,147,483,647, where a low number indicates a higher priority. If a priority is not supplied, it defaults to 0, the highest priority.
- `queue_partition_key`: Set a queue partition key for the workflow. Use if and only if the queue is partitioned. Partitioned queues apply their per-partition flow control limits (concurrency and rate limits) to each partition separately.
- `authenticated_user`: The authenticated user to associate with the enqueued workflow. Defaults to null.
- `authenticated_roles`: The authenticated roles to associate with the enqueued workflow, as a JSON-encoded array of strings (e.g. `'["admin", "reader"]'`). Defaults to null.
- `delay_until_epoch_ms`: A Unix epoch timestamp (in milliseconds) before which the workflow should not be dequeued. The workflow is enqueued with `DELAYED` status until this time arrives, after which it becomes `ENQUEUED` and eligible to run. Must be `>= 0`. Defaults to null (the workflow is enqueued immediately).
- `application_name`: The application that owns and runs the enqueued workflow.
- `object_name`: If the workflow is a method of a [durable object](../python/tutorials/durable-objects.md), the object name of its type. Must be given together with `object_id`, and not with `class_name` or `config_name`. Defaults to null.
- `object_id`: If the workflow is a method of a durable object, the object ID of the instance to run it on. Defaults to null.

### dbos.send_message

```sql
CREATE FUNCTION dbos.send_message(
    destination_id TEXT,
    message JSON,
    topic TEXT DEFAULT NULL,
    message_id TEXT DEFAULT NULL
) RETURNS VOID
```

PL/pgSQL for sending a message to a workflow, similar to `DBOS.send`.
Messages can optionally be associated with a topic.

**Parameters:**
- `destination_id`: The workflow to which to send the message.
- `message`: The message to send. Must use [Portable JSON Format](portable-workflows.md#portable-json-format).
- `topic`: A topic with which to associate the message. Messages are enqueued per-topic on the receiver.
- `message_id`: A unique ID for the message. If a message ID is set, the message will only be sent once no matter how many times `send_message` is called with this ID.

## System Database Tables

### dbos.workflow_status

This table stores workflow execution information.
Each row represents a different workflow execution.

**Columns:**
- **workflow_uuid**: The unique identifier of the workflow execution.
- **status**: The status of the workflow execution. One of `PENDING`, `SUCCESS`, `ERROR`, `MAX_RECOVERY_ATTEMPTS_EXCEEDED`, `ENQUEUED`, `DELAYED`, `SUSPENDED`, or `CANCELLED`.
- **name**: The name of the workflow function.
- **authenticated_user**: The user who ran the workflow. Empty string if not set.
- **assumed_role**: The role used to run this workflow.  Empty string if authorization is not required.
- **authenticated_roles**: All roles the authenticated user has, if any.
- **created_at**: The epoch timestamp of when this workflow was created (enqueued or started).
- **updated_at**: The latest epoch timestamp when this workflow status was updated.
- **application_version**: The application version of this workflow code.
- **class_name**: The class name of the workflow function.
- **config_name**: The name of the configured instance of this workflow, if any.
- **object_name**: If this workflow is a method of a [durable object](../python/tutorials/durable-objects.md), the object name of its type. Null otherwise.
- **object_id**: If this workflow is a method of a durable object, the object ID of the instance it runs on. Null otherwise.
- **recovery_attempts**: The number of attempts (so far) to recover this workflow.
- **queue_name**: If this workflow is or was enqueued, the name of the queue.
- **executor_id**: The ID of the executor that ran this workflow.
- **workflow_timeout_ms**: The timeout of the workflow, if specified.
- **workflow_deadline_epoch_ms**: The deadline at which the workflow times out, if the workflow has a timeout. Derived when the workflow starts by adding the timeout to the workflow start time (which may be different than the creation time for enqueued workflows).
- **started_at_epoch_ms**: If this workflow was enqueued, the time at which it was dequeued and began execution.
- **deduplication_id**: The deduplication key for this workflow, if any.
- **priority**: The priority of this workflow on its queue, if enqueued. Defaults to 0 if not specified. Lower priorities execute first.
- **queue_partition_key**: The key associated with the workflow, if on a partitioned queue.
- **forked_from**: The ID of the workflow that this was forked from, if applicable.
- **was_forked_from**: Whether this workflow has ever been forked from by another workflow.
- **parent_workflow_id**: The ID of the parent workflow, if this workflow was started as a child of another workflow.
- **delay_until_epoch_ms**: For workflows in the `DELAYED` state, the epoch timestamp at which the workflow should transition to `ENQUEUED` and become eligible for execution. For workflows in the `SUSPENDED` state, the epoch timestamp at which the workflow should be re-enqueued.
- **owner_xid**: The ownership token of the execution currently running this workflow, used to [detect concurrent executions](./concurrent-executions.md#workflow-ownership). Null when no execution owns the workflow.
- **creator_xid**: Internal transaction ID used to prevent duplicate workflow starts.
- **application_id**: Internal field used only in DBOS Cloud.
- **serialization**: The name of the serialization format used for this workflow's inputs, output, and error (e.g. `java_jackson`, `py_pickle`, `portable_json`). Null if the default serializer was used.
- **rate_limited**: Whether this workflow was dequeued from a rate-limited queue.
- **completed_at**: The epoch timestamp (in milliseconds) at which this workflow reached a terminal state (`SUCCESS`, `ERROR`, `CANCELLED`, or `MAX_RECOVERY_ATTEMPTS_EXCEEDED`). Null while the workflow is still active.
- **attributes**: Custom key-value attributes attached to this workflow, if any. Stored in Postgres as GIN-indexed JSONB, so workflows can be efficiently searched by attribute.
- **schedule_name**: If this workflow was started by a [scheduled workflow](#dbosworkflow_schedules), the name of its schedule.
- **debounce_deadline_epoch_ms**: If this workflow is debounced with a debounce timeout, the epoch timestamp past which its execution can no longer be delayed.
- **is_debounced**: Whether this workflow was created by a debouncer.
- **application_name**: The application that owns this workflow.
- **suspend_key**: For a workflow suspended in `recv`, the topic on which it is waiting. For a workflow suspended waiting for other workflows' results, an internal key identifying what it awaits.
- **result_waiter_ids**: The IDs of workflows [suspended](../python/tutorials/workflow-tutorial.md#suspending-workflows) waiting for this workflow's result, null if there are none. When this workflow completes, it wakes them.
- **archive_pending**: `TRUE` while a completed workflow is waiting to be copied to the application's [workflow archive](../python/tutorials/workflow-archiving.md), null otherwise. Set only when the application is configured with a workflow archive and the workflow has an application name. Retention in such an application doesn't delete workflows with `archive_pending` set.

### dbos.workflow_input
This table stores workflow inputs.
Each row represents a different workflow execution and is written when the workflow is created.

**Columns:**
- **workflow_uuid**: The unique identifier of the workflow execution.
- **inputs**: The serialized inputs of the workflow execution.
- **retention_timestamp**: The epoch timestamp (in milliseconds) when this row was written. Used when applying [retention policies](../conductor/retention.md).

### dbos.workflow_output
This table stores workflow outputs.
Each row represents a different workflow execution and is written when the workflow completes.

**Columns:**
- **workflow_uuid**: The unique identifier of the workflow execution.
- **output**: The serialized workflow output, if any.
- **error**: The serialized error thrown by the workflow, if any.
- **retention_timestamp**: The epoch timestamp (in milliseconds) when this row was written. Used when applying [retention policies](../conductor/retention.md).

### dbos.operation_outputs
This table stores the outputs of workflow steps.
Each row represents a different workflow step execution.
Executions of DBOS methods like `DBOS.sleep` and `DBOS.send` are also recorded here as steps, as is enqueueing or starting a child workflow.

**Columns:**
- **workflow_uuid**: The unique identifier of the workflow execution this function belongs to.
- **function_id**: The monotonically increasing ID of the step (starts from 0, or from 1 in Python) within the workflow, based on the order in which steps execute.
- **function_name**: The name of the step.
- **output**: The serialized step output, if any.
- **error**: The serialized error thrown by the step, if any.
- **child_workflow_id**: If the step starts a new child workflow, its ID.
- **started_at_epoch_ms**: The epoch timestamp of when this step started execution.
- **completed_at_epoch_ms**: The epoch timestamp of when this step completed.
- **serialization**: The name of the serialization format used for this step's output and error. Null if the workflow's default serializer was used.
- **application_name**: The application that ran this step.
- **retention_timestamp**: The epoch timestamp (in milliseconds) when this row was written. Used when applying [retention policies](../conductor/retention.md).

### dbos.notifications
This table stores workflow messages/notifications.
Each entry represents a different message.

**Columns:**
- **destination_uuid**: The ID of the workflow to which the message is sent.
- **topic**: The topic to which the message is sent.
- **message**: The serialized contents of the message.
- **created_at_epoch_ms**: The epoch timestamp when this message was created.
- **message_uuid**: The unique ID of the message.
- **serialization**: The name of the serialization format used for the message. Null if the default serializer was used.
- **consumed**: Whether the message has been consumed by a `DBOS.recv` call.
- **consumed_by_function_id**: The ID of the step (the `DBOS.recv` call) that consumed the message, if it has been consumed.

### dbos.workflow_events
This table stores workflow events.
Each entry represents a different event.

**Columns:**
- **workflow_uuid**: The ID of the workflow that published this event.
- **key**: The key of the event.
- **value**: The serialized value of the event.
- **serialization**: The name of the serialization format used for the event value. Null if the default serializer was used.

### dbos.workflow_events_history
This table stores historic changes to workflow events over time.
Each entry represents a distinct value of a workflow event during the workflow lifetime.

**Columns:**
- **workflow_uuid**: The ID of the workflow that published this event.
- **function_id**: The monotonically increasing ID of the step that set this value.
- **key**: The key of the event.
- **value**: The serialized value of the event.
- **serialization**: The name of the serialization format used for the event value. Null if the default serializer was used.

### dbos.streams
This table stores workflow streams.
Each entry represents a different message in a stream.

**Columns:**
- **workflow_uuid**: The ID of the workflow that wrote this stream message.
- **key**: The key of the stream.
- **value**: The serialized value of the message.
- **offset**: The offset of the message in the stream (the first message written has offset 0, the second offset 1, and so on).
- **function_id**: The monotonically increasing step ID responsible for emitting this stream.
- **serialization**: The name of the serialization format used for the stream value. Null if the default serializer was used.

### dbos.external_objects
This table tracks objects stored with external storage, so that DBOS can delete them after their owner workflow is deleted.
Each entry represents a single object.

**Columns:**
- **object_key**: The object's key in its store.
- **store_id**: The ID of the store holding the object.
- **workflow_uuid**: The ID of the workflow that owns the object.
- **created_at**: The epoch timestamp (in milliseconds) at which the object was stored.

### dbos.application_versions
This table stores registered application versions.
Each time DBOS launches, it records the current application version.
The latest version is determined by the highest timestamp.

**Columns:**
- **version_id**: A unique ID for this version.
- **version_name**: The unique name of this version.
- **version_timestamp**: The epoch timestamp (in milliseconds) of this version. Used to determine the latest version.
- **created_at**: The epoch timestamp (in milliseconds) when this version was first registered.
- **application_name**: The application that registered this version. Version names remain unique across all applications sharing a system database.

### dbos.workflow_schedules
This table stores scheduled workflow definitions.
Each entry represents a different scheduled workflow.

**Columns:**
- **schedule_id**: The unique identifier of the schedule.
- **schedule_name**: The human-readable name of the schedule. Must be unique.
- **workflow_name**: The name of the workflow function to execute on schedule.
- **workflow_class_name**: The class name of the workflow function, if it is a class method.
- **schedule**: The cron expression or schedule definition.
- **status**: The status of the schedule. One of `ACTIVE` or `PAUSED`. Defaults to `ACTIVE`.
- **context**: The serialized schedule context.
- **last_fired_at**: The timestamp of when the schedule last fired.
- **automatic_backfill**: Whether the schedule should automatically backfill missed executions on startup.
- **cron_timezone**: The IANA timezone name in which the cron expression is evaluated.
- **queue_name**: The name of the durable queue on which scheduled workflow invocations are enqueued, if any.
- **queue_partition_key**: The partition key under which scheduled workflow invocations are enqueued, if the queue is partitioned.
- **object_name**: If the scheduled workflow is a durable object method, the object name of its type.
- **object_id**: If the scheduled workflow is a durable object method, the object ID of the instance it runs on.
- **application_name**: The application that owns this schedule and runs its workflows.

### dbos.durable_object_state
This table stores the state of [durable objects](../python/tutorials/durable-objects.md).
Each row is one key-value pair of one durable object instance.
State is not tied to any workflow, so deleting workflows doesn't delete it.

**Columns:**
- **application_name**: The application that owns this state.
- **object_name**: The object name of the durable object's type.
- **object_id**: The object ID of the durable object instance.
- **key**: The state key.
- **value**: The serialized value.
- **serialization**: The name of the serialization format used for the value, such as `py_pickle` or `portable_json`.
- **updated_at**: The epoch timestamp (in milliseconds) at which the value was last written.

The primary key is (`application_name`, `object_name`, `object_id`, `key`).

### dbos.queues
This table stores [durable queue](../architecture.md#durable-queues) definitions.
Each row represents a different queue.
A queue is partitioned if any of its `partition_*` limits is set.

**Columns:**
- **queue_id**: A unique ID for this queue.
- **name**: The queue's unique name.
- **concurrency**: The maximum number of workflows from this queue that may run concurrently across all DBOS processes. `NULL` means unlimited.
- **worker_concurrency**: The maximum number of workflows from this queue that may run concurrently on a single DBOS process. `NULL` means unlimited.
- **rate_limit_max**: If a rate limit is set, the maximum number of workflows that may be started in a period.
- **rate_limit_period_sec**: If a rate limit is set, the length of the period in seconds.
- **partition_concurrency**: The maximum number of workflows from any one partition of this queue that may run concurrently across all DBOS processes. `NULL` means unlimited.
- **partition_worker_concurrency**: The maximum number of workflows from any one partition of this queue that may run concurrently on a single DBOS process. `NULL` means unlimited.
- **partition_rate_limit_max**: If a per-partition rate limit is set, the maximum number of workflows that may be started from any one partition in a period.
- **partition_rate_limit_period_sec**: If a per-partition rate limit is set, the length of the period in seconds.
- **polling_interval_sec**: The interval at which workers poll the database for new workflows on this queue.
- **created_at**: The epoch timestamp (in milliseconds) when this queue was first registered.
- **updated_at**: The epoch timestamp (in milliseconds) when this queue's configuration was last updated.
- **application_name**: The application that owns this queue and dequeues workflows from it.

### dbos.dbos_migrations
This table tracks which DBOS system database schema migrations have been applied.

**Columns:**
- **version**: The version number of the most recently applied system database schema migration.
