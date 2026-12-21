---
sidebar_position: 10
title: Workflows
title_meta: Durable Workflows in Java
description: Write durable workflows in Java with DBOS that resume from the last completed step after a crash, with idempotency, timeouts, and durable sleep.
toc_max_heading_level: 3
---

Workflows provide **durable execution** so you can write programs that are **resilient to any failure**.
Workflows are comprised of [steps](./step-tutorial.md), which wrap ordinary Java methods.
If a workflow is interrupted for any reason (e.g., an executor restarts or crashes), when your program restarts the workflow automatically resumes execution from the last completed step.

To write a workflow, annotate a method with [`@Workflow`](../reference/workflows-steps.md#workflow).
All workflow methods must be registered before DBOS is launched.
A workflow method can have any parameters and return type (including void), as long as they are serializable.

Here's an example of a workflow:

```java
interface Example {
  public String workflow();
}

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

  @Override
  @Workflow
  public String workflow() {
    dbos.runStep(() -> stepOne(), "stepOne");
    dbos.runStep(() -> stepTwo(), "stepTwo");
    return "success";
  }
}

public class App {
  public static void main(String[] args) throws Exception {
    // Configure and create a DBOS instance
    DBOSConfig config = ...
    DBOS dbos = new DBOS(config);

    // Register the workflow, creating a proxy object
    Example proxy = dbos.registerProxy(Example.class, new ExampleImpl(dbos));

    // Launch DBOS after registering all workflows
    dbos.launch();

    // Call the registered workflow through the proxy
    String result = proxy.workflow();
    System.out.println("Workflow result: " + result);
  }
}
```

## Starting Workflows In The Background

One common use-case for workflows is building reliable background tasks that keep running even when your program is interrupted, restarted, or crashes.
You can use [`startWorkflow`](../reference/workflows-steps.md#startworkflow) to start a workflow in the background.
When you start a workflow this way, it returns a [workflow handle](../reference/workflows-steps.md#workflowhandle), from which you can access information about the workflow or wait for it to complete and retrieve its result.

Here's an example:

```java
public void runWorkflowExample(DBOS dbos, Example proxy) throws Exception {
  // Start the background task
  WorkflowHandle<String, RuntimeException> handle = dbos.startWorkflow(() -> proxy.workflow());

  // Wait for the background task to complete and retrieve its result
  String result = handle.getResult();
  System.out.println("Workflow result: " + result);
}
```

After starting a workflow in the background, you can use [`retrieveWorkflow`](../reference/methods.md#retrieveworkflow) to retrieve a workflow's handle from its ID.
You can also retrieve a workflow's handle from outside of your DBOS application with [`DBOSClient.retrieveWorkflow`](../reference/client.md#retrieveworkflow).

If you need to run many workflows in the background and manage their concurrency or flow control, use [queues](./queue-tutorial.md).

## Workflow IDs and Idempotency

Every time you execute a workflow, that execution is assigned a unique ID, by default a [UUID](https://en.wikipedia.org/wiki/Universally_unique_identifier).
You can access this ID from the [`DBOS.workflowId`](../reference/methods.md#workflowid) method.
Workflow IDs are useful for communicating with workflows and developing interactive workflows.

You can set the workflow ID of a workflow using `withWorkflowId` method of `WorkflowOptions` or `StartWorkflowOptions`.
Workflow IDs are **globally unique** within your application.
An assigned workflow ID acts as an idempotency key: if a workflow is called multiple times with the same ID, it executes only once.
This is useful if your operations have side effects like making a payment or sending an email.
For example:

```java
public void directInvocationExample(DBOS dbos, Example proxy) throws Exception {
  String myID = "unique-workflow-id-123";
  WorkflowOptions options = new WorkflowOptions().withWorkflowId(myID);
  try (var _ctx = options.setContext()) {
    var result = proxy.workflow();
    System.out.println("Result: " + result);
  }
}

public void startWorkflowExample(DBOS dbos, Example proxy) throws Exception {
  String myID = "unique-workflow-id-123";
  WorkflowHandle<String, RuntimeException> handle = dbos.startWorkflow(
    () -> proxy.workflow(),
    new StartWorkflowOptions().withWorkflowId(myID)
  );
  String result = handle.getResult();
  System.out.println("Result: " + result);
}
```

By default, if you start a workflow with an ID that is already in use, DBOS returns a handle to the existing workflow instead of starting a new one.
To instead throw an exception when a workflow ID is already in use, set `WorkflowIdReusePolicy.REJECT` with `withWorkflowIdReusePolicy` on [`StartWorkflowOptions`](../reference/workflows-steps.md#startworkflowoptions), [`WorkflowOptions`](../reference/workflows-steps.md#workflowoptions), or [`EnqueueOptions`](../reference/client.md#enqueueoptions).
The call then throws [`DBOSWorkflowIdInUseException`](../reference/methods.md#dbosworkflowidinuseexception), whatever the existing workflow's status, and leaves that workflow unchanged:

```java
public String submitOrder(DBOS dbos, Example proxy, String orderId) {
  try {
    WorkflowHandle<String, RuntimeException> handle = dbos.startWorkflow(
        () -> proxy.workflow(),
        new StartWorkflowOptions()
            .withWorkflowId("order-" + orderId)
            .withWorkflowIdReusePolicy(WorkflowIdReusePolicy.REJECT));
    return handle.getResult();
  } catch (DBOSWorkflowIdInUseException e) {
    return "already started";
  }
}
```

## Determinism

Workflows are in most respects normal Java methods.
They can have loops, branches, conditionals, and so on.
However, a workflow method must be **deterministic**: if called multiple times with the same inputs, it should invoke the same steps with the same inputs in the same order (given the same return values from those steps).
If you need to perform a non-deterministic operation like accessing the database, calling a third-party API, generating a random number, or getting the local time, you shouldn't do it directly in a workflow method.
Instead, you should do all non-deterministic operations in [steps](./step-tutorial.md).

:::warning
Java's threading and concurrency APIs are non-deterministic. You should use them only inside steps.
:::

For example, **don't do this**:

```java
@Workflow
public String workflow() {
    // Random number generation is not deterministic!
    // This workflow is not idempotent!
    int randomChoice = new Random().nextInt(2);
    if (randomChoice == 0) {
        dbos.runStep(() -> stepOne(), "stepOne");
    } else {
        dbos.runStep(() -> stepTwo(), "stepTwo");
    }
    return "success";
}
```

Instead, do this:

```java
private int generateChoice() {
    return new Random().nextInt(2);
}

@Workflow
public String workflow() {
    // this workflow is idempotent because the random number generation
    // is inside a step so it only gets executed once per workflow ID
    int randomChoice = dbos.runStep(() -> generateChoice(), "generateChoice");
    if (randomChoice == 0) {
        dbos.runStep(() -> stepOne(), "stepOne");
    } else {
        dbos.runStep(() -> stepTwo(), "stepTwo");
    }
    return "success";
}
```

## Workflow Timeouts

You can set a timeout for a workflow using [`withTimeout`](../reference/workflows-steps.md#startworkflow) in `WorkflowOptions` and `StartWorkflowOptions`.

When the timeout expires, the workflow and all its children (by default) are cancelled. 
Cancelling a workflow sets its status to CANCELLED and preempts its execution at the beginning of its next step. 
A child workflow started without a timeout of its own inherits its parent's **deadline**, the moment the parent's timeout expires, so it can't outlive its parent, even if it is enqueued and waits in the queue.
You can detach a child workflow from its parent's deadline by starting it with its own timeout using `withTimeout`, or with no timeout using `Timeout.none()`.

Timeouts are **start-to-completion**: if a workflow is [enqueued](./queue-tutorial.md), the timeout does not begin until the workflow is dequeued and starts execution. 
Also, timeouts are durable: they are stored in the database and persist across restarts, so workflows can have very long timeouts.

```java
// set timeout for direct invocation
var options = new WorkflowOptions().withTimeout(Duration.ofHours(12));
try (var _ctx = options.setContext()) {
    proxy.workflow();
}

// set timeout with start workflow
var handle = dbos.startWorkflow(
    () -> proxy.workflow(),
    new StartWorkflowOptions().withTimeout(Duration.ofHours(12))
);
```

## Durable Sleep

You can use [`sleep`](../reference/methods.md#sleep) to put your workflow to sleep for any period of time.
This sleep is **durable**&mdash;DBOS saves the wakeup time in the database so that even if the workflow is interrupted and restarted multiple times while sleeping, it still wakes up on schedule.

Sleeping is useful for scheduling work to run in the future (even days, weeks, or months from now).
For example:

```java
public String runTask(String task) {
    // Execute the task...
    return "task completed";
}

@Workflow
public String exampleWorkflow(Duration sleepTime, String task) {
    // Sleep for the specified duration
    dbos.sleep(sleepTime);

    // Execute the task after sleeping
    String result = dbos.runStep(
        () -> runTask(task),
        "runTask"
    );

    return result;
}
```

## Suspending Workflows

:::info
Suspending workflows is part of the [DBOS Enterprise Extensions](../../enterprise-extensions.md) and requires DBOS Java 1.4 or later.
:::

Normally, a workflow that is waiting stays in memory, holding a thread and potentially queue capacity until the wait ends.
If your application has many workflows with long waits, you can instead **suspend** them.
A suspended workflow's execution exits and its status becomes `SUSPENDED`, so it uses no memory, threads, or queue capacity.
When its wait ends, DBOS returns it to the queue it was running on (or an internal queue, if it wasn't enqueued) and it resumes from its last completed step, just as it would after a crash.

To enable suspending, add the `dev.dbos:transact-enterprise` artifact and set [`withSuspendMode`](../reference/lifecycle.md#dbosconfig) in your DBOS configuration.
Suspending is a DBOS Enterprise Extensions feature, so it also needs a DBOS key: connect to Conductor with [`withConductorKey`](../reference/lifecycle.md#dbosconfig), or, in development, set [`withTransactEnterpriseKey`](../reference/lifecycle.md#dbosconfig).
Without a key, `dbos.launch()` throws `IllegalStateException`, unless the application runs on DBOS Cloud or connects to a self-hosted Conductor, set with `withConductorDomain`, that grants it without one.

```java
DBOSConfig config = DBOSConfig.defaults("my-app-name")
    .withDatabaseUrl(System.getenv("DBOS_SYSTEM_JDBC_URL"))
    .withConductorKey(System.getenv("DBOS_CONDUCTOR_KEY"))
    .withSuspendMode(true);
```

With the Spring Boot starter, set it from a [`DBOSConfigCustomizer`](../reference/spring-boot-starter.md#dbosconfigcustomizer) bean.

Then pass `true` as the `suspend` argument to either of the two waits that can suspend: sleeping and waiting for a message.

When using workflow suspension, keep in mind that:

- **Queue limits apply upon wake.** A suspended workflow doesn't count against its queue's concurrency limits, but when it wakes it must wait for capacity like any other enqueued workflow.
- **Workflow timeouts and cancellation still apply** while a workflow is suspended.
- **Turn suspend mode on in every process that may run a suspending workflow.** A process without it throws `IllegalStateException` when it runs, recovers, or resumes a workflow that reaches a `sleep` or `recv` with `suspend` set to `true`, even one whose wait was already recorded.
- **Processes with suspend mode on wake suspended workflows**, each only its own application's. Each checks once a second for suspended workflows whose wait has ended and returns them to their queues. A `send`, from any process or a `DBOSClient`, or the end of a sleep or timeout, only marks a workflow as ready to wake.
- **Suspending throws `DBOSWorkflowSuspendedException`**, an `Error`, to exit the execution. `catch (Exception e)` doesn't catch it, but `catch (Throwable t)` or `catch (Error e)` does and must rethrow it.
- **Every process reading the system database must know the `SUSPENDED` status** before you turn suspend mode on: DBOS Java 1.4, Python 3.5.0, TypeScript 5.5 or later. An older process fails on, or misreads, a suspended workflow, and a message sent from DBOS Java 1.3 doesn't wake one.

### Suspending While Sleeping

Pass `true` as the `suspend` argument to [`sleep`](../reference/methods.md#sleep) to suspend the workflow until the sleep ends.
A sleep with at most one second left doesn't suspend.

```java
@Workflow
public void sendReminder(String user) {
    // Sleep suspended for 30 days, then send the reminder
    dbos.sleep(Duration.ofDays(30), true);
    dbos.runStep(() -> sendEmail(user), "sendEmail");
}
```

### Suspending While Waiting for a Message

Pass `true` as the `suspend` argument to [`recv`](../reference/methods.md#recv) to suspend the workflow until a message arrives on its topic or the timeout passes.
If a message is already waiting, `recv` returns it without suspending.

```java
@Workflow
public void processOrder(Order order) {
    // Suspend for up to a day waiting for payment confirmation
    Optional<String> payment = dbos.<String>recv("payment", Duration.ofDays(1), true);
    if (payment.isEmpty()) {
        dbos.runStep(() -> cancelOrder(order), "cancelOrder");
    } else {
        dbos.runStep(() -> shipOrder(order), "shipOrder");
    }
}
```

Any [`send`](./workflow-communication.md#send) on that topic wakes the workflow, including one from a [`DBOSClient`](../reference/client.md) or a process without suspend mode.

## Debouncing Workflows

You can debounce workflows to delay their execution until some time has passed since the workflow was last called.
This is useful for preventing wasted work when a workflow may be triggered multiple times in quick succession.
For example, if a user is editing an input field, you can debounce their changes to execute a processing workflow only after they haven't edited the field for some time:

```java
@Workflow
public String processInput(String userInput) {
    ...
}

var debouncer = dbos.<String>debouncer()
    .withDebounceTimeout(Duration.ofMinutes(5));

// Each time a user submits a new input, debounce the processInput workflow.
// The workflow will wait until 60 seconds after the user stops submitting new inputs,
// then process the last input submitted.
void onUserInputSubmit(String userId, String userInput) {
    debouncer.debounce(
        userId,
        Duration.ofSeconds(60),
        () -> svc.processInput(userInput));
}
```

See the [debouncing reference](../reference/methods.md#debouncing) for more details.

## Workflow Guarantees

Workflows provide the following reliability guarantees.
These guarantees assume that the application and database may crash and go offline at any point in time, but are always restarted and return online.

1.  Workflows always run to completion.  If a DBOS process is interrupted while executing a workflow and restarts, it resumes the workflow from the last completed step.
2.  [Steps](./step-tutorial.md) are tried _at least once_ but are never re-executed after they complete.  If a failure occurs inside a step, the step may be retried, but once a step has completed (returned a value or thrown an exception to the calling workflow), it will never be re-executed.

If an exception is thrown from a workflow, the workflow **terminates**&mdash;DBOS records the exception, sets the workflow status to `ERROR`, and **does not recover the workflow**.
This is because uncaught exceptions are assumed to be nonrecoverable.
If your workflow performs operations that may transiently fail (for example, sending HTTP requests to unreliable services), those should be performed in [steps with configured retries](./step-tutorial.md#configurable-retries).
DBOS provides [tooling](../reference/methods.md#workflow-management-methods) to help you identify failed workflows and examine the specific uncaught exceptions.
