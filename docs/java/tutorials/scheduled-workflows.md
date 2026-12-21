---
sidebar_position: 70
title: Scheduled Workflows
title_meta: Java Cron Jobs & Scheduled Workflows
description: Run Java cron jobs on multiple servers without duplicate runs, and backfill missed runs, with DBOS schedules that survive restarts.
---

You can schedule DBOS [workflows](./workflow-tutorial.md) to run automatically on a cron schedule.
Scheduled workflows are **exactly-once**: DBOS assigns each firing a deterministic workflow ID derived from the schedule name and scheduled time, so even if your application restarts mid-execution, each scheduled invocation runs exactly once.
Each time a scheduled fires, its workflow is executed by exactly one worker process.

## Declaring Schedules with `applySchedules`

The recommended way to declare schedules is to call `dbos.applySchedules()` once after `dbos.launch()`. This atomically creates or replaces the named schedules, so your code is always the source of truth:

```java
DBOS dbos = new DBOS(config);
Example proxy = dbos.registerProxy(Example.class, new ExampleImpl(dbos));
dbos.launch();

dbos.applySchedules(
    new WorkflowSchedule("every-minute", "everyMinute", "com.example.ExampleImpl", "0 * * * * *"),
    new WorkflowSchedule("daily-report", "dailyReport", "com.example.ExampleImpl", "0 0 9 * * *")
        .withCronTimezone(ZoneId.of("America/New_York"))
);
```

A workflow invoked by a `WorkflowSchedule` must accept exactly two arguments: an `Instant` for the scheduled fire time and an `Object` for the optional context attached via `withContext(...)`:

```java
@Workflow
public void everyMinute(Instant scheduled, Object context) {
    // scheduled: the exact cron fire time (used for the workflow ID)
    // context: the value passed via withContext(), or null if not set
}
```

`applySchedules` is idempotent: re-running it on every startup always results in the declared set of schedules, with no duplicates.

When `applySchedules` updates an existing schedule, it replaces the entire definition with the new declaration, so any optional setting left unset is cleared.
For example, if a schedule was routed to a named queue and you re-apply it without `withQueueName(...)`, it reverts to the default scheduler queue.
The schedule's status and last-fired time are preserved.

### WorkflowSchedule Parameters

```java
new WorkflowSchedule(String scheduleName, String workflowName, String className, String cron)
```

- **scheduleName**: A unique name for this schedule (used for management operations).
- **workflowName**: The name of the workflow method to invoke (as registered, or as set by `@Workflow(name=...)`).
- **className**: The fully-qualified class name, or the short name set by [`@WorkflowClassName`](../reference/workflows-steps.md#workflowclassname).
- **cron**: A [Spring 5.3+ CronExpression](https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/scheduling/support/CronExpression.html).

:::info
https://www.spring-cron-generator.net/ is an online tool composing and understanding Spring cron expressions.
:::

Common optional configuration via `with` methods:

| Method | Description |
|--------|-------------|
| `withCronTimezone(ZoneId)` | Interpret the cron in this timezone (default: UTC). |
| `withAutomaticBackfill(true)` | Retroactively start any firings missed while the app was down. |
| `withQueueName(String)` | Enqueue executions on this queue instead of the default scheduler queue. |
| `withStatus(ScheduleStatus.PAUSED)` | Create the schedule in a paused state. |
| `withContext(Object)` | Attach a serializable context object passed to the workflow. |
| `withApplicationName(String)` | The application that owns the schedule and runs its workflows, when several applications [share a system database](../../explanations/sharing-a-system-database.md). Defaults to the creating application. |

:::info
Scheduled runs always record their inputs with the application's configured serializer.
A `serializationStrategy` declared on the scheduled workflow's `@Workflow` annotation is ignored for scheduled runs, whether they are fired by the cron, [backfilled](#backfill), or [triggered](#triggering-a-schedule-immediately).
:::

## Runtime Schedule Management

Schedules can also be created, paused, resumed, and deleted at runtime:

```java
// Create a schedule at runtime (throws if name already exists)
dbos.createSchedule(
    new WorkflowSchedule("on-demand", "processReport", "com.example.ReportImpl", "0 0 * * * *"));

// Pause and resume
dbos.pauseSchedule("daily-report");
dbos.resumeSchedule("daily-report");

// Inspect
Optional<WorkflowSchedule> s = dbos.getSchedule("every-minute");
List<WorkflowSchedule> active = dbos.listSchedules(
    List.of(ScheduleStatus.ACTIVE), null, null);

// Delete
dbos.deleteSchedule("on-demand");
```

## Backfill

If your application was down for a period and you need to retroactively run the scheduled workflows that were missed, use `backfillSchedule`:

```java
Instant start = Instant.parse("2025-01-01T00:00:00Z");
Instant end   = Instant.parse("2025-01-02T00:00:00Z");
List<WorkflowHandle<Object, Exception>> handles =
    dbos.backfillSchedule("every-minute", start, end);
```

DBOS uses the same deterministic workflow IDs as the live scheduler, so executions that already ran are skipped.

Backfills (manual or automatic) compute missed executions using the schedule's **current** cron expression.
If you update a schedule's cron expression and then backfill, the backfill generates one execution per tick of the new expression over the requested window—including times the old expression would never have matched.
For example, changing a daily schedule to an hourly one and then backfilling yesterday enqueues 24 executions, not 1.

You can also enable **automatic backfill** on a schedule so DBOS does this for you on every startup:

```java
new WorkflowSchedule("every-minute", "everyMinute", "com.example.ExampleImpl", "0 * * * * *")
    .withAutomaticBackfill(true)
```

## Triggering a Schedule Immediately

To fire a scheduled workflow immediately outside its normal cadence:

```java
WorkflowHandle<?, ?> handle = dbos.triggerSchedule("daily-report");
```
