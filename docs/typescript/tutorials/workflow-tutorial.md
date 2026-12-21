---
sidebar_position: 10
title: Workflows
title_meta: Durable Workflows in TypeScript
description: Write durable workflows in TypeScript with DBOS that resume from the last completed step after a crash, with idempotency, timeouts, and durable sleep.
toc_max_heading_level: 3
---

Workflows provide **durable execution** so you can write programs that are **resilient to any failure**.
Workflows are comprised of [steps](./step-tutorial.md), which wrap ordinary TypeScript (or JavaScript) functions.
If a workflow is interrupted for any reason (e.g., an executor restarts or crashes), when your program restarts the workflow automatically resumes execution from the last completed step.

To write a workflow, register a TypeScript function with `DBOS.registerWorkflow`.
The function's inputs and outputs must be serializable to JSON.
For example:

```typescript
async function stepOne() {
  DBOS.logger.info("Step one completed!");
}

async function stepTwo() {
  DBOS.logger.info("Step two completed!");
}

async function workflowFunction() {
  await DBOS.runStep(() => stepOne(), {name: "stepOne"});
  await DBOS.runStep(() => stepTwo(), {name: "stepTwo"});
}
const workflow = DBOS.registerWorkflow(workflowFunction)

await workflow();
```

Alternatively, you can register workflows and steps with decorators:

```typescript
export class Example {
  @DBOS.step()
  static async stepOne() {
    DBOS.logger.info("Step one completed!");
  }

  @DBOS.step()
  static async stepTwo() {
    DBOS.logger.info("Step two completed!");
  }

  // Call steps from workflows
  @DBOS.workflow()
  static async exampleWorkflow() {
    await Example.stepOne();
    await Example.stepTwo();
  }
}

await Example.exampleWorkflow();
```

## Starting Workflows In The Background

One common use-case for workflows is building reliable background tasks that keep running even when your program is interrupted, restarted, or crashes.
You can use [`DBOS.startWorkflow`](../reference/methods.md#dbosstartworkflow) to start a workflow in the background.
If you start a workflow this way, it returns a [workflow handle](../reference/methods.md#workflow-handles), from which you can access information about the workflow or wait for it to complete and retrieve its result.

Here's an example:

```javascript
class Example {
    @DBOS.workflow()
    static async exampleWorkflow(var1: string, var2: string) {
        return var1 + var2;
    }
}

async function main() {
    // Start exampleWorkflow in the background
    const handle = await DBOS.startWorkflow(Example).exampleWorkflow("one", "two");
    // Wait for the workflow to complete and return its results
    const result = await handle.getResult();
}
```

After starting a workflow in the background, you can use [`DBOS.retrieveWorkflow`](../reference/methods.md#dbosretrieveworkflow) to retrieve a workflow's handle from its ID.
You can also retrieve a workflow's handle from outside of your DBOS application with [`DBOSClient.retrieveWorkflow`](../reference/client.md#retrieveworkflow).

If you need to run many workflows in the background and manage their concurrency or flow control, you can also use [DBOS queues](./queue-tutorial.md).

## Workflow IDs and Idempotency

Every time you execute a workflow, that execution is assigned a unique ID, by default a [UUID](https://en.wikipedia.org/wiki/Universally_unique_identifier).
You can access this ID through the `DBOS.workflowID` context variable.
Workflow IDs are useful for communicating with workflows and developing interactive workflows.

You can set the workflow ID of a workflow as an argument to `DBOS.startWorkflow()`.
Workflow IDs must be **globally unique** for your application.
An assigned workflow ID acts as an idempotency key: if a workflow is called multiple times with the same ID, it executes only once.
This is useful if your operations have side effects like making a payment or sending an email.
Workflow IDs are also useful for communicating with workflows and developing interactive workflows - see [Communicating with Workflows](./workflow-communication.md) for more details.

For example:

```javascript
class Example {
    @DBOS.workflow()
    static async exampleWorkflow(var1: string, var2: string) {
        // ...
    }
}

async function main() {
    const myID: string = ...
    const handle = await DBOS.startWorkflow(Example, {workflowID: myID}).exampleWorkflow("one", "two");
    const result = await handle.getResult();
}
```

By default, if you start a workflow with an ID that is already in use, DBOS returns a handle to the existing workflow instead of starting a new one.
To instead throw an error when a workflow ID is already in use, set `workflowIDReusePolicy: 'reject'` in [`DBOS.startWorkflow`](../reference/methods.md#dbosstartworkflow):

```typescript
import { DBOS, Error as DBOSErrors } from "@dbos-inc/dbos-sdk";

async function submitOrder(orderID: string, order: Order) {
  try {
    const handle = await DBOS.startWorkflow(processOrder, {
      workflowID: `order-${orderID}`,
      workflowIDReusePolicy: 'reject',
    })(order);
    return await handle.getResult();
  } catch (e) {
    if (DBOSErrors.isWorkflowIDInUseError(e)) {
      return 'already started';
    }
    throw e;
  }
}
```

## Determinism

Workflows are in most respects normal TypeScript functions.
They can have loops, branches, conditionals, and so on.
However, a workflow function must be **deterministic**: if called multiple times with the same inputs, it should invoke the same steps with the same inputs in the same order (given the same return values from those steps).
If you need to perform a non-deterministic operation like accessing the database, calling a third-party API, generating a random number, or getting the local time, you shouldn't do it directly in a workflow function.
Instead, you should do all non-deterministic operations in [steps](./step-tutorial.md).

For example, **don't do this**:

```javascript
async function exampleWorkflowFunction() {
    const choice = Math.random() > 0.5 ? 1 : 0;
    if (choice === 0) {
        await stepOne();
    } else {
        await stepTwo();
    }
}
const exampleWorkflow = DBOS.registerWorkflow(exampleWorkflowFunction);
```

Do this instead:

```javascript
async function exampleWorkflowFunction() {
    const choice = await DBOS.runStep(
        () => Promise.resolve(Math.random() > 0.5 ? 1 : 0),
        { name: "generateChoice" }
    );
    if (choice === 0) {
        await stepOne();
    } else {
        await stepTwo();
    }
}
const exampleWorkflow = DBOS.registerWorkflow(exampleWorkflowFunction);
```

### Running Steps In Parallel
Initiating several concurrent steps in a workflow, followed by awaiting them with `Promise.allSettled`, is valid as long as the steps are started in a deterministic order.  For example the following is allowed:
```typescript
const results = await Promise.allSettled([
  step1("arg1"),
  step2("arg2"),
  step3("arg3"),
  step4("arg4"),
])
```
This is allowed because each step is started in a well-defined sequence before awaiting.

By contrast, the following is not allowed:
```typescript
const results = await Promise.allSettled([
  (async () => { await step1("arg1"); await step2("arg3"); })(),
  (async () => { await step3("arg2"); await step4("arg4"); })(),
]);
```
Here, `step2` and `step4` may be started in either order since their execution depends on the relative time taken by `step1` and `step3`.

To run sequences of steps concurrently in a single workflow, reserve their step IDs in a deterministic order with [`DBOS.reserveStep`](../reference/workflows-steps.md#dbosreservestep), then run each step from its reservation.
Each step is recorded at its reserved position in the workflow's history, no matter when it actually starts:

```typescript
// Reserve step IDs in a deterministic order before starting any concurrent work
const [r1, r2, r3, r4] = [DBOS.reserveStep(), DBOS.reserveStep(), DBOS.reserveStep(), DBOS.reserveStep()];
const results = await Promise.allSettled([
  (async () => {
    await r1.run(() => step1("arg1"), { name: "step1" });
    await r2.run(() => step2("arg2"), { name: "step2" });
  })(),
  (async () => {
    await r3.run(() => step3("arg3"), { name: "step3" });
    await r4.run(() => step4("arg4"), { name: "step4" });
  })(),
]);
```

Alternatively, start child workflows with [`startWorkflow`](#starting-workflows-in-the-background) and await the results from their `WorkflowHandle`s.

Avoid using `Promise.all` because of how it handles errors and rejections.  When any promise rejects, `Promise.all` immediately fails, leaving the other promises unresolved.  If one of those later throws an unhandled exception, it can crash your Node.js process.  Instead, prefer `Promise.allSettled`, which safely waits for all promises to complete and reports their outcomes.

If DBOS detects that a single execution of a workflow recorded different results for the same step, it throws a `DBOSStepNondeterminismError`, indicating the workflow is not deterministic.

## Workflow Timeouts

You can set a timeout for a workflow by passing a `timeoutMS` argument to `DBOS.startWorkflow`.
When the timeout expires, the workflow **and all its children** are cancelled.
Cancelling a workflow sets its status to `CANCELLED` and preempts its execution at the beginning of its next step.
A step that is executing when the workflow times out can observe the cancellation through [`DBOS.stepStatus.cancelSignal`](../reference/methods.md#dbosstepstatus) and stop early.

Timeouts are **start-to-completion**: a workflow's timeout does not begin until the workflow starts execution.
Also, timeouts are **durable**: they are stored in the database and persist across restarts, so workflows can have very long timeouts.

Example syntax:

```javascript
async function taskFunction(task) {
    // ...
}
const taskWorkflow = DBOS.registerWorkflow(taskFunction);

async function main() {
  const task = ...
  const timeout = ... // Timeout in milliseconds
  const handle = await DBOS.startWorkflow(taskWorkflow, {timeoutMS: timeout})(task);
}
```

## Durable Sleep

You can use [`DBOS.sleep()`](../reference/methods.md#dbossleep) to put your workflow to sleep for any period of time.
This sleep is **durable**&mdash;DBOS saves the wakeup time in the database so that even if the workflow is interrupted and restarted multiple times while sleeping, it still wakes up on schedule.

Sleeping is useful for scheduling a workflow to run in the future (even days, weeks, or months from now).
For example:

```javascript
@DBOS.workflow()
static async exampleWorkflow(timeToSleep, task) {
    await DBOS.sleep(timeToSleep);
    await runTask(task);
}
```

For long sleeps, you can [suspend the workflow](#suspending-workflows) so it uses no resources while it sleeps.

## Suspending Workflows

:::info
Suspending workflows is part of the [DBOS Enterprise Extensions](../../enterprise-extensions.md) package.
:::

Normally, a workflow that is waiting stays in memory, potentially holding queue capacity until the wait ends.
If your application has many workflows with long waits, you can instead **suspend** them.
A suspended workflow's execution exits and its status becomes `SUSPENDED`, so it uses no memory or queue capacity.
When its wait ends, DBOS returns it to the queue it was running on and it resumes from its last completed step, just as it would after a crash.

To enable suspending, set [`suspendMode`](../reference/configuration.md#dbos-transact-enterprise-settings) in your DBOS configuration:

```typescript
DBOS.setConfig({
  name: "my-app-name",
  systemDatabaseUrl: process.env.DBOS_SYSTEM_DATABASE_URL,
  suspendMode: true,
});
await DBOS.launch();
```

Then pass `{ suspend: true }` to any of the three waits that can suspend: sleeping, waiting for a message, and waiting for another workflow.

When using workflow suspension, keep in mind that:

- **Queue limits apply upon wake.** A suspended workflow doesn't count against its queue's concurrency limits, but when it wakes it must wait for capacity like any other enqueued workflow.
- **Workflow timeouts and cancellation still apply** while a workflow is suspended.
- **Suspending throws `DBOSWorkflowSuspendedError`** to exit the execution. If you wrap a suspending call in a `try`/`catch`, rethrow this error; otherwise, your `catch` block runs even though nothing failed:

```typescript
try {
  const message = await DBOS.recv("topic", { timeoutSeconds: 3600, suspend: true });
} catch (e) {
  if (e instanceof DBOSWorkflowSuspendedError) throw e;
  // Handle other errors
}
```

### Suspending While Sleeping

Pass `{ suspend: true }` to [`DBOS.sleep`](../reference/methods.md#dbossleep) to suspend the workflow until the sleep ends.
A sleep of at most one second doesn't suspend.

```typescript
async function sendReminderFunction(user: string) {
  // Sleep suspended for 30 days, then send the reminder
  await DBOS.sleep(30 * 24 * 60 * 60 * 1000, { suspend: true });
  await DBOS.runStep(() => sendEmail(user), { name: "sendEmail" });
}
const sendReminder = DBOS.registerWorkflow(sendReminderFunction);
```

### Suspending While Waiting for a Message

Pass `{ suspend: true }` to [`DBOS.recv`](../reference/methods.md#dbosrecv) to suspend the workflow until a message arrives on its topic or the timeout passes.

```typescript
async function processOrderFunction(order: Order) {
  // Suspend for up to a day waiting for payment confirmation
  const payment = await DBOS.recv<Payment>("payment", { timeoutSeconds: 24 * 60 * 60, suspend: true });
  if (payment === null) {
    await DBOS.runStep(() => cancelOrder(order), { name: "cancelOrder" });
  } else {
    await DBOS.runStep(() => shipOrder(order), { name: "shipOrder" });
  }
}
const processOrder = DBOS.registerWorkflow(processOrderFunction);
```

### Suspending While Waiting for Another Workflow

Pass `{ suspend: true }` to a handle's [`getResult`](../reference/methods.md#handlegetresult), to [`DBOS.getResult`](../reference/methods.md#dbosgetresult), or to [`DBOS.waitFirst`](../reference/methods.md#dboswaitfirst) to suspend the workflow until the workflow it awaits completes, whether it succeeds, fails, or is cancelled.
For `waitFirst`, the workflow wakes when the first of the workflows it awaits completes, and for `DBOS.getResult` with a timeout, it also wakes when the timeout passes.
If an awaited workflow has already completed, the call returns at once without suspending.

```typescript
async function publishReportFunction(region: string) {
  const handle = await DBOS.startWorkflow(buildReport, { queueName: "reports" })(region);
  // Suspend until buildReport completes, then return its result
  const report = await handle.getResult({ suspend: true });
  await DBOS.runStep(() => publish(report), { name: "publish" });
}
const publishReport = DBOS.registerWorkflow(publishReportFunction);
```


## Debouncing Workflows

You can debounce workflows to delay their execution until some time has passed since the workflow has last been called.
This is useful for preventing wasted work when a workflow may be triggered multiple times in quick succession.
For example, if a user is editing an input field, you can debounce their changes to execute a processing workflow only after they haven't edited the field for some time:

```typescript
async function processInput(userInput: string) {
  ...
}
const processInputWorkflow = DBOS.registerWorkflow(processInput);

// Each time a user submits a new input, debounce the processInput workflow.
// The workflow will wait until 60 seconds after the user stops submitting new inputs,
// then process the last input submitted.
const debouncer = new Debouncer({
  workflow: processInputWorkflow,
});

async function onUserInputSubmit(userId: string, userInput: string) {
  const debounceKey = userId;
  const debouncePeriodMs = 60000; // 60 seconds
  await debouncer.debounce(debounceKey, debouncePeriodMs, userInput);
}
```

See the [debouncing reference](../reference/methods.md#debouncing) for more details.

## Workflows in Classes

You can use static class methods as workflows and steps, just like free functions.
You can also run any instance method as a step with [`DBOS.runStep`](../reference/workflows-steps.md#dbosrunstep).

To use an instance method as a workflow or a `@DBOS.step`, the class must inherit from [`ConfiguredInstance`](../reference/workflows-steps.md#instance-method-workflows), and each instance must have a name that is unique within its class:

```typescript
class MyClass extends ConfiguredInstance {
  constructor(name: string, readonly cfg: MyConfig) {
    super(name);
  }

  // Optional: called during DBOS.launch(), before any workflows run
  override async initialize(): Promise<void> {
    // ... Validate this.cfg
  }

  @DBOS.workflow()
  async testWorkflow(p: string): Promise<void> {
    // ... Operations that use this.cfg
  }
}

// Create every instance before DBOS.launch()
const myClassInstance = new MyClass('instanceA', myConfig);
```

DBOS records each workflow's instance name so that it can recover the workflow on the right instance.
For this to work, you must create all instances before calling `DBOS.launch()`.
You can't schedule workflows that are methods on configured instances or use them as event receivers, such as [Kafka](./externalmessages.md) consumers.

To build long-lived objects whose instances are created on demand and keep their state in Postgres, such as AI agents, use [durable objects](./durable-objects.md) instead.

## Workflow Guarantees

Workflows provide the following reliability guarantees.
These guarantees assume that the application and database may crash and go offline at any point in time, but are always restarted and return online.

1.  Workflows always run to completion.  If a DBOS process is interrupted while executing a workflow and restarts, it resumes the workflow from the last completed step.
2.  [Steps](./step-tutorial.md) are tried _at least once_ but are never re-executed after they complete.  If a failure occurs inside a step, the step may be retried, but once a step has completed (returned a value or thrown an exception to the calling workflow), it will never be re-executed.
3.  [Transactions](./transaction-tutorial.md) commit _exactly once_.  Once a workflow commits a transaction, it will never retry that transaction.

If an exception is thrown from a workflow, the workflow **terminates**&mdash;DBOS records the exception, sets the workflow status to `ERROR`, and **does not recover the workflow**.
This is because uncaught exceptions are assumed to be nonrecoverable.
If your workflow performs operations that may transiently fail (for example, sending HTTP requests to unreliable services), those should be performed in [steps with configured retries](./step-tutorial.md#configurable-retries).
DBOS provides [tooling](./workflow-management.md) to help you identify failed workflows and examine the specific uncaught exceptions.
