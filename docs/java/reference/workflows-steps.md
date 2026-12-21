---
sidebar_position: 20
title: Workflows & Steps
title_meta: Workflows & Steps API Reference for Java
description: API reference for the DBOS @Workflow and @Step annotations in Java, plus workflow handles, step options, and transactional step factories.
toc_max_heading_level: 3
---

## Annotations

### @Workflow

```java
public @interface Workflow {
  String name();

  int maxRecoveryAttempts();

  SerializationStrategy serializationStrategy();
}
```

An annotation that can be applied to a class method to mark it as a durable workflow.

:::info
Workflow methods must be invoked via the proxy object returned by [`registerProxy`](#registerproxy) in order to be durable.
:::

**Parameters:**
- **name**: The workflow name. Must be unique within the class. Defaults to method name if not provided.
- **maxRecoveryAttempts**: Optionally configure the maximum number of times execution of a workflow may be attempted.
This acts as a [dead letter queue](https://en.wikipedia.org/wiki/Dead_letter_queue) so that a buggy workflow that crashes its application (for example, by running it out of memory) does not do so infinitely.
If a workflow exceeds this limit, its status is set to `MAX_RECOVERY_ATTEMPTS_EXCEEDED` and it may no longer be executed.
- **serializationStrategy**: The default [serialization strategy](../reference/methods.md#serialization-strategy) to use for local invocations of this workflow. Set to `SerializationStrategy.PORTABLE` to test [cross-language interoperability](../../explanations/portable-workflows.md). Defaults to `SerializationStrategy.DEFAULT`.

:::tip
When a workflow uses portable serialization, Java automatically coerces JSON arguments to match the method's parameter types. For example, JSON integers are widened to `long`, and ISO-8601 date strings are parsed to `Instant` or `OffsetDateTime`. See [Input Validation and Coercion](#input-validation-and-coercion) below for details.
:::

### @Step
```java
public @interface Step {
  String name();
  int maxAttempts();
  double intervalSeconds();
  double backOffRate();
  Class<? extends StepShouldRetry> shouldRetry();
}
```

An annotation that can be applied to a class method to mark it as a step in a durable workflow.

:::info
Reminder, step methods must be invoked via the proxy object returned by [`registerProxy`](#registerproxy) in order to be durable.
:::

**Parameters:**
- **name**: The step name. Must be unique within the class. Defaults to method name if not provided.
- **maxAttempts**: Maximum number of times this step is retried on failure. Must be greater than zero. Defaults to one.
- **intervalSeconds**: Initial delay between retries in seconds. Must be positive. Defaults to one second.
- **backOffRate**: Exponential backoff multiplier between retries. Must be greater than or equal to one. Defaults to two.
- **shouldRetry**: A class implementing `StepShouldRetry` that decides per-exception whether to retry. The class must have a public no-arg constructor. Defaults to always retrying. Use this to short-circuit retries for non-transient errors without exhausting `maxAttempts`. See [`StepShouldRetry`](#stepshouldretry).

#### StepShouldRetry

```java
@FunctionalInterface
public interface StepShouldRetry {
  boolean shouldRetry(Throwable e);
}
```

Implement this interface and pass the class to `@Step(shouldRetry = MyPolicy.class)` to control whether a given exception should trigger a retry. Return `true` to retry, `false` to fail immediately.

The class must be `public` and have a public no-arg constructor.

**Example:**

```java
public class NoRetryOnValidation implements StepShouldRetry {
    @Override
    public boolean shouldRetry(Throwable e) {
        return !(e instanceof ValidationException);
    }
}

// Usage:
@Step(maxAttempts = 5, shouldRetry = NoRetryOnValidation.class)
public String fetchData(String id) { ... }
```

### @WorkflowClassName

```java
public @interface WorkflowClassName {
  String value();
}
```

An annotation applied to a workflow **implementation class** (not the interface) to assign it a stable, portable class name for workflow registration.

Without this annotation, workflows are registered under their fully-qualified Java class name (e.g., `com.example.MyServiceImpl`). Using `@WorkflowClassName` replaces that with a shorter, language-agnostic name that survives refactoring and enables cross-language interoperability.

**Example:**

```java
@WorkflowClassName("MyService")
public class MyServiceImpl implements MyService {
    @Workflow
    public String processOrder(String orderId) { ... }
}
```

This workflow is registered as `processOrder/MyService/` instead of `processOrder/com.example.MyServiceImpl/`.

:::tip
Use `@WorkflowClassName` whenever a workflow may be invoked from another language (Python, TypeScript) or when you want workflow IDs to remain stable across package renames.
:::

## Input Validation and Coercion

Java automatically coerces portable JSON arguments to match the workflow method's parameter types.
No opt-in is required&mdash;this happens transparently for all portable workflows.

Common coercions include:

| JSON Type | Java Method Parameter | Coercion |
|-----------|----------------------|----------|
| Integer (`30000`) | `long` | Integer &rarr; long |
| Double (`1.01`) | `double` | Double &rarr; double |
| String (`"2025-06-15T10:30:00Z"`) | `Instant` | ISO-8601 parsing |
| String (`"2025-06-15T10:30:00+02:00"`) | `OffsetDateTime` | ISO-8601 parsing |
| JSON array | `ArrayList<T>` | Element-wise coercion |
| JSON object | `Map<String, Object>` | LinkedHashMap &rarr; Map |

If coercion fails (for example, a JSON object where a `String` is expected), the workflow is marked as `ERROR` with a descriptive message.

```java
// This workflow expects (String, long), but portable JSON delivers (String, Integer).
// Java coerces the Integer to long automatically.
@Workflow
public String processOrder(String orderId, long quantity) {
    return "order:" + orderId + " qty:" + quantity;
}
```

For more context on why input coercion matters for cross-language workflows, see [Input Validation and Coercion](../../explanations/portable-workflows.md#input-validation-and-coercion).

## Methods

### registerProxy

```java
<T> T registerProxy(Class<T> interfaceClass, T implementation)
<T> T registerProxy(Class<T> interfaceClass, T implementation, String instanceName)
```

Register the workflows in a class, returning a proxy object from which the class methods may be invoked as durable workflows.
All workflows must be registered before DBOS is launched.

:::info
`transact-spring-boot-starter` handles proxy creation and workflow registration automatically. 
If you're using `transact-spring-boot-starter`, you _don't_ need to call registerProxy manually.
:::

**Example Syntax:**

```java
interface Example {
    public void workflow();
}

class ExampleImpl implements Example {
    @Workflow
    public void workflow() {
        return;
    }
}

DBOS dbos = new DBOS(config);
Example proxy = dbos.registerProxy(Example.class, new ExampleImpl());
dbos.launch();
proxy.workflow();
```

**Parameters:**
- **interfaceClass**: The interface class whose workflows are to be registered.
- **implementation**: An instance of the class whose workflows to register.
- **instanceName**: A unique name for this class instance. Use only when you are creating multiple instances of a class and your workflow depends on class instance variables. When DBOS needs to recover a workflow belonging to that class, it looks up the class instance using `instanceName` so it can recover the workflow using the right instance of its class.


### startWorkflow

```java
<T, E extends Exception> WorkflowHandle<T, E> startWorkflow(ThrowingSupplier<T, E> workflow)
<T, E extends Exception> WorkflowHandle<T, E> startWorkflow(ThrowingSupplier<T, E> workflow, StartWorkflowOptions options)
<E extends Exception> WorkflowHandle<Void, E> startWorkflow(ThrowingRunnable<E> workflow)
<E extends Exception> WorkflowHandle<Void, E> startWorkflow(ThrowingRunnable<E> workflow, StartWorkflowOptions options)
```

Start a workflow in the background and return a handle to it.
Optionally enqueue it on a DBOS queue.
The `startWorkflow` method resolves after the workflow is durably started; at this point the workflow is guaranteed to run to completion even if the app is interrupted.

**Example Syntax**:

```java
interface Example {
    public void workflow();
}

class ExampleImpl implements Example {
    @Workflow
    public void workflow() {
        return;
    }
}

DBOS dbos = new DBOS(config);
Example proxy = dbos.registerProxy(Example.class, new ExampleImpl());
dbos.launch();
dbos.startWorkflow(() -> proxy.workflow(), new StartWorkflowOptions());
```

### StartWorkflowOptions

`StartWorkflowOptions` is a with-based configuration record for parameterizing `dbos.startWorkflow`. All fields are optional.

**Constructors:**
```java
new StartWorkflowOptions()
```
Create workflow options with all fields set to their defaults.

```java
new StartWorkflowOptions(String workflowId)
```
Shortcut for `new StartWorkflowOptions().withWorkflowId(workflowId)`.
Note that the `String` argument is a **workflow ID**, not a queue name: `new StartWorkflowOptions("my-queue")` starts the workflow with ID `my-queue` rather than enqueueing it.
To enqueue, use the `QueueName` constructor below.

```java
new StartWorkflowOptions(QueueName queue)
```
Shortcut for `new StartWorkflowOptions().withQueue(queue)`.
[`QueueName`](./queues.md#queuename) wraps a queue's name so it cannot be confused with a workflow ID; create one with `QueueName.of("my-queue")`.

```java
new StartWorkflowOptions(Queue queue)
```
*(deprecated since 1.1)* Use `new StartWorkflowOptions(QueueName.of(queue.name()))` instead.

**Methods:**
- **`withWorkflowId(String workflowId)`** - Set the workflow ID of this workflow.

- **`withWorkflowIdReusePolicy(WorkflowIdReusePolicy policy)`** - What to do when a workflow with this workflow's ID already exists, whatever its status:
  - `WorkflowIdReusePolicy.RETURN_EXISTING` (the default, also chosen by `null`): return a handle to the existing workflow instead of starting another.
  - `WorkflowIdReusePolicy.REJECT`: throw [`DBOSWorkflowIdInUseException`](./methods.md#dbosworkflowidinuseexception) and leave the existing workflow unchanged.

  Applies to starting and to enqueueing. See [Workflow IDs and Idempotency](../tutorials/workflow-tutorial.md#workflow-ids-and-idempotency).

- **`withQueue(QueueName queue)`** / **`withQueue(String queueName)`** - Instead of starting the workflow directly, enqueue it on this queue.
  `withQueue(Queue queue)` is *(deprecated since 1.1)*; pass the queue's name instead.

- **`withTimeout(Timeout timeout)`** - Set a timeout using a [`Timeout`](./methods.md#timeout) object. Use this overload to pass `Timeout.none()` (run without a timeout and don't inherit the parent's deadline) or `Timeout.inherit()` (bound the workflow by the calling workflow's deadline).

- **`withTimeout(Duration timeout)`** / **`withTimeout(long value, TimeUnit unit)`** - Set an explicit timeout duration for this workflow. When the timeout expires, the workflow **and all its children** are cancelled. Cancelling a workflow sets its status to `CANCELLED` and preempts its execution at the beginning of its next step.

  Timeouts are **start-to-completion**: if a workflow is enqueued, the timeout does not begin until the workflow is dequeued and starts execution. Also, timeouts are **durable**: they are stored in the database and persist across restarts, so workflows can have very long timeouts.

  A child workflow inherits its parent's **deadline** (the moment the parent's timeout expires), not its timeout, so when a workflow's deadline expires all of its child workflows (and their children, and so on) are also cancelled, including children still waiting in a queue. A child's bound is the first of these that is set:
  1. the timeout, `Timeout.none()`, `Timeout.inherit()`, or deadline given in this `StartWorkflowOptions`;
  2. the timeout or deadline set by an enclosing [`WorkflowOptions`](#workflowoptions) block;
  3. the parent's deadline.

  To detach a child workflow from its parent's deadline, start it with its own explicit timeout, or with `Timeout.none()`.

- **`withNoTimeout()`** - Explicitly remove any inherited timeout or deadline from this workflow.

- **`withDeadline(Instant deadline)`** *(deprecated since 1.2)* - Use `withTimeout` instead; no other DBOS SDK lets a caller set a deadline. Set a deadline for this workflow. If the workflow is executing at the time of the deadline, the workflow **and all its children** are cancelled. Cancelling a workflow sets its status to `CANCELLED` and preempts its execution at the beginning of its next step.

  Deadlines are **durable**: they are stored in the database and persist across restarts.

  Deadlines are propagated to child workflows by default, so when a workflow's deadline expires all of its child workflows (and their children, and so on) are also cancelled.

:::info
An explicit timeout and deadline cannot both be set: building a `StartWorkflowOptions` with both throws `IllegalArgumentException`.
:::

- **`withPriority(int priority)`** - May only be used when enqueuing. The priority of the enqueued workflow in the specified queue. Workflows with the same priority are dequeued in FIFO (first in, first out) order. Priority values can range from `0` to `2,147,483,647`, where a low number indicates a higher priority. A negative priority throws `IllegalArgumentException`. Workflows without assigned priorities have priority `0`, the highest priority. Priority works on every queue; no queue configuration is needed.

- **`withDeduplicationId(String deduplicationId)`** - May only be used when enqueuing. At any given time, only one workflow with a specific deduplication ID can be enqueued in the specified queue. If a workflow with a deduplication ID is currently enqueued, delayed, suspended, or actively executing (status `ENQUEUED`, `PENDING`, `DELAYED`, or `SUSPENDED`), subsequent workflow enqueue attempts with the same deduplication ID in the same queue will raise an exception. On a partitioned queue, the deduplication ID applies across the whole queue, whatever the partition key; to deduplicate within one partition, include the partition key in the ID.

- **`withQueuePartitionKey(String queuePartitionKey)`** - Set a queue partition key for the workflow. Use if and only if the queue is partitioned, which it is when any per-partition limit (`partitionConcurrency`, `partitionWorkerConcurrency`, or `partitionRateLimit`) is set, or when it was registered with the deprecated `partitionQueue` flag. Per-partition limits apply to each partition key separately; queue-wide limits still apply to the queue as a whole, except on a queue registered with the deprecated `partitionQueue` flag, where they apply to each partition instead. See [Partitioning Queues](../tutorials/queue-tutorial.md#partitioning-queues).

:::info
- Partition keys are required when enqueueing to a partitioned queue.
- Partition keys cannot be used with non-partitioned queues.
- A deduplication ID used with a partition key is deduplicated across the whole queue, not within the partition.
:::

- **`withDelay(Duration delay)`** - Delay the start of the workflow by the specified duration after it is dequeued. Only applicable when enqueuing.

- **`withAppVersion(String appVersion)`** - Tag the workflow with a specific application version, overriding the default version detected at runtime.

- **`withAuthenticatedUser(String user)`** - Set the authenticated user for the workflow.

- **`withAssumedRole(String role)`** - Set the assumed role for the workflow.

- **`withAuthenticatedRoles(String... roles)`** - Set the list of authenticated roles.

- **`withAuthentication(String user, String... roles)`** - Convenience method to set both `authenticatedUser` and `authenticatedRoles` in one call.

- **`withAttributes(Map<String, Object> attributes)`** - Attach custom JSON-serializable key-value metadata to the workflow.

### WorkflowHandle

```java
public interface WorkflowHandle<T, E extends Exception> {

  String workflowId();

  T getResult() throws E;

  WorkflowStatus getStatus();
}
```

WorkflowHandle provides methods to interact with a running or completed workflow.
The type parameters `T` and `E` represents the expected return type of the workflow and the checked exceptions it may throw.
Handles can be used to wait for workflow completion, check status, and retrieve results. 

#### WorkflowHandle.getResult

```java
T getResult() throws E;
```

Wait for the workflow to complete and return its result.

#### WorkflowHandle.getStatus

```java
WorkflowStatus getStatus();
```

Retrieve the WorkflowStatus of the workflow.

#### WorkflowHandle.workflowId

```java
String workflowId();
```

Return the ID of the workflow underlying this handle.

### runStep

```java
<T, E extends Exception> T runStep(ThrowingSupplier<T, E> stepfunc, StepOptions opts) throws E
<T, E extends Exception> T runStep(ThrowingSupplier<T, E> stepfunc, String stepName) throws E
<E extends Exception> void runStep(ThrowingRunnable<E> stepfunc, StepOptions opts) throws E
<E extends Exception> void runStep(ThrowingRunnable<E> stepfunc, String stepName) throws E
```

Run a function as a step.  If called from within a workflow, the result is durably stored.
Returns the output of the step.

**Example Syntax:**

```java
class ExampleImpl implements Example {
    private final DBOS dbos;

    public ExampleImpl(DBOS dbos) {
        this.dbos = dbos;
    }

    private void stepOne() {
        System.out.println("Step one completed!");
    }

    private void stepTwo() {
        System.out.println("Step two completed!");
    }

    @Workflow
    public void workflow() throws InterruptedException {
        dbos.runStep(() -> stepOne(), "stepOne");
        dbos.runStep(() -> stepTwo(), new StepOptions("stepTwo").withMaxAttempts(3));
    }
}
```

### StepOptions

`StepOptions` is a with-based configuration record for parameterizing `dbos.runStep`. All fields except step name are optional.

**Constructors:**
```java
new StepOptions(String name)
```
Create step options and provide a name for this step. By default the step runs once (no retries).

**Methods:**
- **`withMaxAttempts(int n)`** - Maximum number of times to attempt the step. Must be greater than zero. Defaults to `1` (no retries). Set to a value greater than `1` to enable retries on exception.

- **`withRetryInterval(Duration interval)`** - How long to wait before the first retry. Must be positive. Defaults to 1 second.

- **`withBackoffRate(double rate)`** - Exponential backoff multiplier between retries. Must be greater than or equal to 1.0. Defaults to 2.0.

- **`withShouldRetry(Predicate<Throwable> shouldRetry)`** - Supply a predicate that decides per-exception whether to retry. Return `true` to retry, `false` to fail immediately without consuming remaining attempts. Equivalent to the annotation `shouldRetry` parameter but accepts a lambda directly. See [`StepShouldRetry`](#stepshouldretry).


### WorkflowOptions

When workflow functions are called directly, they take their options from the current DBOS context. Setting options into the context is done with a `WorkflowOptions` object and a `setContext()` `try` block on the calling thread:

```java
try (var _opts = new WorkflowOptions(wfId).setContext()) {
    // This workflow is within the `try` and will get `wfId` from the context
    result = workflowClass.workflowMethod(args);
}
```

Workflow options will be restored to prior values at the end of the `try` block.

:::info
When using background execution or queues, workflow options are passed as a `StartWorkflowOptions` argument to `startWorkflow`. `WorkflowOptions` context does not affect `startWorkflow`.
:::

**Constructors:**
```java
new WorkflowOptions()
```
Create workflow options with no workflow ID and no timeout.

```java
new WorkflowOptions(String workflowId)
```
Shortcut for `new WorkflowOptions().withWorkflowId(workflowId)`.

**Fields:**
- **workflowId**: The ID to be assigned to a workflow called within the `try` block
- **timeout**: The timeout to be assigned to all workflows called within the `try` block
- **deadline** *(deprecated since 1.2)*: The deadline to be assigned to all workflows called within the `try` block

**Methods:**

- **`withWorkflowId(String workflowId)`** - Set the [workflow ID](../tutorials/workflow-tutorial.md#workflow-ids-and-idempotency) of the next workflow run.
The first workflow called in the block, including one called inside a nested block that sets no ID of its own, takes the ID; later workflows in the block get IDs of their own.

- **`withWorkflowIdReusePolicy(WorkflowIdReusePolicy policy)`** - What to do when a workflow with the block's ID already exists: return it (`RETURN_EXISTING`, the default) or throw [`DBOSWorkflowIdInUseException`](./methods.md#dbosworkflowidinuseexception) (`REJECT`). The policy applies to whichever workflow takes the block's ID, whether called directly, started, or enqueued; a call that gives its own ID, or its own policy, isn't governed by it. Setting a policy without a workflow ID makes `setContext()` throw `IllegalArgumentException`. [`debounce`](./methods.md#debouncerdebounce) inside a block with `REJECT` throws `IllegalArgumentException`, because the debouncer decides how its workflow starts.

- **`withTimeout(Timeout timeout)`** / **`withTimeout(Duration timeout)`** / **`withTimeout(long value, TimeUnit unit)`** - Set a timeout for all enclosed workflow invocations. When the timeout expires, the workflow **and all its children** are cancelled. Timeouts are **start-to-completion**: the timeout does not begin until the workflow starts execution. Timeouts are also **durable**: they persist across restarts. Child workflows inherit the workflow's deadline, not its timeout.

  A timeout or deadline set here replaces both the timeout and the deadline set by an enclosing `WorkflowOptions` block, which return when this block closes. A timeout, `Timeout.none()`, `Timeout.inherit()`, or deadline given for a call in [`StartWorkflowOptions`](#startworkflowoptions) or `EnqueueOptions` replaces both of those set here.

- **`withNoTimeout()`** - Explicitly opt out of any inherited timeout. The workflow called within the `try` block will run without a timeout regardless of any timeout in the surrounding context.

- **`withDeadline(Instant deadline)`** *(deprecated since 1.2)* - Use `withTimeout` instead. Set an absolute deadline for all enclosed workflow invocations. At the deadline time, the workflow **and all its children** are cancelled. Deadlines are propagated to child workflows by default.

:::info
An explicit timeout and deadline cannot both be set.
:::

- **`withAuthenticatedUser(String user)`** - Set the authenticated user for the workflow. Stored in the workflow record and accessible via `DBOS.authenticatedUser()`.

- **`withAssumedRole(String role)`** - Set the assumed role for the workflow. Accessible via `DBOS.assumedRole()`.

- **`withAuthenticatedRoles(String... roles)`** - Set the list of authenticated roles. Accessible via `DBOS.authenticatedRoles()`.

- **`withAuthentication(String user, String... roles)`** - Convenience method to set both `authenticatedUser` and `authenticatedRoles` in one call.

- **`withAttributes(Map<String, Object> attributes)`** - Attach custom JSON-serializable key-value metadata to the workflow. Stored in the workflow record and searchable via `ListWorkflowsInput.withAttributes(Map)`. Pass `null` or an empty map to set no attributes.

## Step Factories

A step factory commits your database work and the DBOS step checkpoint in the **same transaction**, making the step exactly-once even for database writes.
On workflow retry, the recorded output is replayed without re-executing the callback.

Step factories must be constructed before `dbos.launch()`; constructing one after launch throws `IllegalStateException`. DBOS registers every factory at launch so that it can delete the factory's checkpoints when a workflow finishes or is [rewound](./methods.md#rewindworkflow). Each constructor immediately opens a connection to verify the datasource is PostgreSQL and to create the `tx_step_outputs` table in the target schema if it does not already exist.

**Common constructor parameters:**
- **dbos**: The DBOS runtime instance.
- **schema**: The PostgreSQL schema to use for `tx_step_outputs`. Defaults to the DBOS system schema from configuration.
- **serializer**: The serializer to use for step outputs. Defaults to the serializer from `dbos` configuration.

Every step factory method takes a `stepName` used for observability. Steps are identified by their sequential position within the workflow execution, not by name.

See the [Step Factory tutorial](../tutorials/step-factory-tutorial.md) for full examples.

### JdbcStepFactory

Module: `dev.dbos:transact` (core module, no extra dependency).
Package: `dev.dbos.transact.txstep`.

```java
new JdbcStepFactory(DBOS dbos, DataSource dataSource)
new JdbcStepFactory(DBOS dbos, DataSource dataSource, String schema)
new JdbcStepFactory(DBOS dbos, DataSource dataSource, DBOSSerializer serializer)
new JdbcStepFactory(DBOS dbos, DataSource dataSource, String schema, DBOSSerializer serializer)
```

#### txStep

```java
<R, X extends Exception> R txStep(TransactionalFunction<R, X> callback, String stepName) throws X
<R, X extends Exception> R txStep(TransactionalFunction<R, X> callback, StepFactoryOptions options) throws X
<X extends Exception> void txStep(TransactionalRunnable<X> callback, String stepName) throws X
<X extends Exception> void txStep(TransactionalRunnable<X> callback, StepFactoryOptions options) throws X
```

Executes `callback` as an idempotent DBOS step inside a JDBC transaction. If a result is already recorded for this step (e.g. on workflow retry), the callback is skipped and the cached result is returned.

The callback receives an open `Connection` with autocommit disabled. It must **not** call `commit`, `rollback`, or `close` — the factory manages the transaction lifecycle.

The step automatically retries on PostgreSQL serialization failures (SQL state `40001`) and deadlocks (`40P01`).

#### StepFactoryOptions

```java
new StepFactoryOptions(String name)
new StepFactoryOptions(String name, IsolationLevel isolationLevel)
```

Options for `txStep`. Pass instead of a bare `String` step name to control transaction isolation.

**`IsolationLevel`** enum (`dev.dbos.transact.txstep`):
- `DEFAULT` — leave the connection pool's default isolation level unchanged
- `READ_COMMITTED`
- `REPEATABLE_READ`
- `SERIALIZABLE`
- `READ_UNCOMMITTED`

**Example:**

```java
factory.txStep(conn -> {
    // critical section — use serializable isolation
    conn.prepareStatement("INSERT INTO orders(id) VALUES (?)").executeUpdate();
    return orderId;
}, new StepFactoryOptions("insertOrder", IsolationLevel.SERIALIZABLE));
```

**`TransactionalFunction<R, X>`** — database work that returns a result:
```java
@FunctionalInterface
interface TransactionalFunction<R, X extends Exception> {
    R execute(Connection conn) throws X;
}
```

**`TransactionalRunnable<X>`** — database work with no return value:
```java
@FunctionalInterface
interface TransactionalRunnable<X extends Exception> {
    void execute(Connection conn) throws X;
}
```

---

### JdbiStepFactory

Module: `dev.dbos:transact-jdbi-step-factory`.
Package: `dev.dbos.transact.jdbi`.

```java
new JdbiStepFactory(DBOS dbos, Jdbi jdbi)
new JdbiStepFactory(DBOS dbos, Jdbi jdbi, String schema)
new JdbiStepFactory(DBOS dbos, Jdbi jdbi, DBOSSerializer serializer)
new JdbiStepFactory(DBOS dbos, Jdbi jdbi, String schema, DBOSSerializer serializer)
new JdbiStepFactory(DBOS dbos, Jdbi jdbi, DataSource dataSource)
new JdbiStepFactory(DBOS dbos, Jdbi jdbi, DataSource dataSource, String schema, DBOSSerializer serializer)
```

- **dataSource**: The pool `jdbi` was created from, as in `Jdbi.create(dataSource)`. Jdbi doesn't expose its pool, so pass it when it may be the pool the DBOS system database uses (as with the Spring Boot starter's defaults). DBOS then checks that a step's workflow execution still owns the workflow on the step's own connection, instead of taking a second connection from the same pool.

#### inStep

```java
<R, X extends Exception> R inStep(HandleCallback<R, X> callback, String stepName) throws X
<R, X extends Exception> R inStep(HandleCallback<R, X> callback, JdbiStepOptions options) throws X
```

Executes `callback` as an idempotent DBOS step inside a JDBI transaction, returning a result. The callback receives an open `Handle`. It must **not** call `commit`, `rollback`, or `close`.

The step automatically retries on PostgreSQL serialization failures (SQL state `40001`) and deadlocks (`40P01`).

#### useStep

```java
<X extends Exception> void useStep(HandleConsumer<X> callback, String stepName) throws X
<X extends Exception> void useStep(HandleConsumer<X> callback, JdbiStepOptions options) throws X
```

Void variant of `inStep`. Accepts a `HandleConsumer` for callers that do not need to return a value.

#### JdbiStepOptions

```java
new JdbiStepOptions(String name)
new JdbiStepOptions(String name, TransactionIsolationLevel isolationLevel)
```

Options for `inStep`/`useStep`. Pass instead of a bare `String` step name to control transaction isolation using JDBI's `TransactionIsolationLevel` enum (`org.jdbi.v3.core.transaction`).

---

### JooqStepFactory

Module: `dev.dbos:transact-jooq-step-factory`.
Package: `dev.dbos.transact.jooq`.

```java
new JooqStepFactory(DBOS dbos, DSLContext dsl)
new JooqStepFactory(DBOS dbos, DSLContext dsl, String schema)
new JooqStepFactory(DBOS dbos, DSLContext dsl, DBOSSerializer serializer)
new JooqStepFactory(DBOS dbos, DSLContext dsl, String schema, DBOSSerializer serializer)
```

#### txStepResult

```java
<T> T txStepResult(TransactionalCallable<T> callback, String stepName)
```

Executes `callback` as an idempotent DBOS step inside a jOOQ transaction, returning a result. The callback receives a jOOQ `Configuration` with an open transaction. It must **not** commit or close the underlying connection.

#### txStep

```java
void txStep(TransactionalRunnable transactional, String stepName)
```

Void variant of `txStepResult`. Accepts a jOOQ `TransactionalRunnable` for callers that do not need to return a value.

---

### @TransactionalStep

Spring Boot annotation from the `transact-spring-txstep-starter` module. See [`@TransactionalStep`](./spring-boot-starter.md#transactionalstep) in the Spring Boot Starter reference.