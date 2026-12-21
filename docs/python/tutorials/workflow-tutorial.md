---
sidebar_position: 10
title: Workflows
title_meta: Durable Workflows in Python
description: Write durable workflows in Python with DBOS that resume from the last completed step after a crash, with idempotency, timeouts, and durable sleep.
toc_max_heading_level: 3
---

Workflows provide **durable execution** so you can write programs that are **resilient to any failure**.
Workflows help you write fault-tolerant background tasks, data processing pipelines, AI agents, and more.

You can make a function a workflow by annotating it with [`@DBOS.workflow()`](../reference/decorators.md#workflow).
Workflows call [steps](./step-tutorial.md), which are Python functions annotated with [`@DBOS.step()`](../reference/decorators.md#step).
If a workflow is interrupted for any reason, DBOS automatically recovers its execution from the last completed step.

Here's an example of a workflow:

```python
@DBOS.step()
def step_one():
    print("Step one completed!")

@DBOS.step()
def step_two():
    print("Step two completed!")

@DBOS.workflow()
def workflow():
    step_one()
    step_two()
```

## Starting Workflows In The Background

One common use-case for workflows is building reliable background tasks that keep running even when the program is interrupted, restarted, or crashes.
You can use [`DBOS.start_workflow`](../reference/contexts.md#start_workflow) to start a workflow in the background.
If you start a workflow this way, it returns a [workflow handle](../reference/workflow_handles.md), from which you can access information about the workflow or wait for it to complete and retrieve its result.

Here's an example:

```python
@DBOS.workflow()
def background_task(input):
    # ...
    return output

# Start the background task
handle: WorkflowHandle = DBOS.start_workflow(background_task, input)
# Wait for the background task to complete and retrieve its result.
output = handle.get_result()
```

After starting a workflow in the background, you can use [`DBOS.retrieve_workflow`](../reference/contexts.md#retrieve_workflow) to retrieve a workflow's handle from its ID.
You can also retrieve a workflow's handle from outside of your DBOS application with [`DBOSClient.retrieve_workflow`](../reference/client.md#retrieve_workflow).

If you need to run many workflows in the background and manage their concurrency or flow control, you can also use [DBOS queues](./queue-tutorial.md).

## Workflow IDs and Idempotency

Every time you execute a workflow, that execution is assigned a unique ID, by default a [UUID](https://en.wikipedia.org/wiki/Universally_unique_identifier).
You can access this ID through the [`DBOS.workflow_id`](../reference/contexts.md#workflow_id) context variable.
Workflow IDs are useful for communicating with workflows and developing interactive workflows.

You can set the workflow ID of a workflow with [`SetWorkflowID`](../reference/contexts.md#setworkflowid).
Workflow IDs must be **globally unique** for your application.
An assigned workflow ID acts as an idempotency key: if a workflow is called multiple times with the same ID, it executes only once.
This is useful if your operations have side effects like making a payment or sending an email.
For example:

```python
@DBOS.workflow()
def example_workflow():
    DBOS.logger.info(f"I am a workflow with ID {DBOS.workflow_id}")

with SetWorkflowID("very-unique-id"):
    example_workflow()
```

By default, if you start a workflow with an ID that is already in use, DBOS returns a handle to (or, for a direct call, the result of) the existing workflow instead of starting a new one.
To instead raise an error when a workflow ID is already in use, set `workflow_id_reuse_policy="reject"` in [`SetWorkflowID`](../reference/contexts.md#setworkflowid):

```python
from dbos import error as dboserror

try:
    with SetWorkflowID("very-unique-id", workflow_id_reuse_policy="reject"):
        example_workflow()
except dboserror.DBOSWorkflowIDInUseError:
    # A workflow with this ID already exists
    ...
```

## Determinism

Workflows are in most respects normal Python functions.
They can have loops, branches, conditionals, and so on.
However, a workflow function must be **deterministic**: if called multiple times with the same inputs, it should invoke the same steps with the same inputs in the same order (given the same return values from those steps).
If you need to perform a non-deterministic operation like accessing the database, calling a third-party API, generating a random number, or getting the local time, you shouldn't do it directly in a workflow function.
Instead, you should do non-deterministic operations in [steps](./step-tutorial.md).

For example, **don't do this**:

```python
@DBOS.workflow()
def example_workflow():
    choice = random.randint(0, 1)
    if choice == 0:
        step_one()
    else:
        step_two()
```

Do this instead:

```python
@DBOS.step()
def generate_choice():
    return random.randint(0, 1)

@DBOS.workflow()
def example_workflow(friend: str):
    choice = generate_choice()
    if choice == 0:
        step_one()
    else:
        step_two()
```

If DBOS detects that a single execution of a workflow recorded different results for the same step, it raises a `DBOSStepNondeterminismError`, indicating the workflow is not deterministic.

## Workflow Timeouts

You can set a timeout for a workflow with [`SetWorkflowTimeout`](../reference/contexts.md#setworkflowtimeout).
When the timeout expires, the workflow **and all its children** are cancelled.
Cancelling a workflow sets its status to `CANCELLED` and preempts its execution at the beginning of its next step.
To cancel an executing async step immediately rather than waiting for it to complete, mark the step as [`preemptible`](../reference/decorators.md#step).

Timeouts are **start-to-completion**: if a workflow is enqueued, the timeout does not begin until the workflow is dequeued and starts execution.
Also, timeouts are **durable**: they are stored in the database and persist across restarts, so workflows can have very long timeouts.

Example syntax:

```python
@DBOS.workflow()
def example_workflow():
    ...

# If the workflow does not complete within 10 seconds, it times out and is cancelled
with SetWorkflowTimeout(10):
    example_workflow()
```

## Durable Sleep

You can use [`DBOS.sleep()`](../reference/contexts.md#sleep) to put your workflow to sleep for any period of time.
This sleep is **durable**&mdash;DBOS saves the wakeup time in the database so that even if the workflow is interrupted and restarted multiple times while sleeping, it still wakes up on schedule.

Sleeping is useful for scheduling a workflow to run in the future (even days, weeks, or months from now).
For example:

```python
@DBOS.workflow()
def schedule_task(time_to_sleep, task):
  # Durably sleep for some time before running the task
  DBOS.sleep(time_to_sleep)
  run_task(task)
```

For long sleeps, you can [suspend the workflow](#suspending-workflows) so it uses no resources while it sleeps.

## Suspending Workflows

:::info
Suspending workflows is part of the [DBOS Enterprise Extensions](../../enterprise-extensions.md) package.
:::

Normally, a workflow that is waiting stays in memory, holding a thread and potentially queue capacity until the wait ends.
If your application has many workflows with long waits, you can instead **suspend** them.
A suspended workflow's execution exits and its status becomes `SUSPENDED`, so it uses no memory, threads, or queue capacity.
When its wait ends, DBOS returns it to the queue it was running on and it resumes from its last completed step, just as it would after a crash.

To enable suspending, set [`suspend_mode`](../reference/configuration.md#dbos-transact-enterprise-settings) in your DBOS configuration:

```python
config: DBOSConfig = {
    "name": "my-app-name",
    "system_database_url": os.environ.get("DBOS_SYSTEM_DATABASE_URL"),
    "suspend_mode": True,
}
DBOS(config=config)
```

Then pass `suspend=True` to any of the three waits that can suspend: sleeping, waiting for a message, and waiting for another workflow.

When using workflow suspension, keep in mind that:

- **Queue limits apply upon wake.** A suspended workflow doesn't count against its queue's concurrency limits, but when it wakes it must wait for capacity like any other enqueued workflow.
- **Workflow timeouts and cancellation still apply** while a workflow is suspended.
- **Suspending raises `DBOSWorkflowSuspendedError`**, a `BaseException`, to exit the execution. `except Exception` doesn't catch it, but a bare `except:` or `except BaseException` does and must re-raise it.

### Suspending While Sleeping

Pass `suspend=True` to [`DBOS.sleep`](../reference/contexts.md#sleep) to suspend the workflow until the sleep ends.
A sleep of at most one second doesn't suspend.

```python
@DBOS.workflow()
def send_reminder(user):
    # Sleep suspended for 30 days, then send the reminder
    DBOS.sleep(30 * 24 * 60 * 60, suspend=True)
    send_email(user)
```

### Suspending While Waiting for a Message

Pass `suspend=True` to [`DBOS.recv`](../reference/contexts.md#recv) to suspend the workflow until a message arrives on its topic or the timeout passes.

```python
@DBOS.workflow()
def process_order(order):
    # Suspend for up to a day waiting for payment confirmation
    payment = DBOS.recv("payment", timeout_seconds=24 * 60 * 60, suspend=True)
    if payment is None:
        cancel_order(order)
    else:
        ship_order(order)
```

### Suspending While Waiting for Another Workflow

Pass `suspend=True` to a handle's [`get_result`](../reference/workflow_handles.md#get_result), to [`DBOS.get_result`](../reference/contexts.md#get_result), or to [`DBOS.wait_first`](../reference/contexts.md#wait_first) to suspend the workflow until the workflow it awaits completes, whether it succeeds, fails, or is cancelled.
For `wait_first`, the workflow wakes when the first of the workflows it awaits completes.
If an awaited workflow has already completed, the call returns at once without suspending.

```python
@DBOS.workflow()
def publish_report(region):
    handle = DBOS.enqueue_workflow("reports", build_report, region)
    # Suspend until build_report completes, then return its result
    report = handle.get_result(suspend=True)
    publish(report)
```

## Debouncing Workflows

You can debounce workflows to delay their execution until some time has passed since the workflow has last been called.
This is useful for preventing wasted work when a workflow may be triggered multiple times in quick succession.
For example, if a user is editing an input field, you can debounce their changes to execute a processing workflow only after they haven't edited the field for some time:

```python
@DBOS.workflow()
def process_input(user_input):
    ...

# Each time a user submits a new input, debounce the process_input workflow.
# The workflow will wait until 60 seconds after the user stops submitting new inputs,
# then process the last input submitted.
debouncer = Debouncer.create(process_input)
def on_user_input_submit(user_id, user_input):
    debounce_key = user_id
    debounce_period_sec = 60
    debouncer.debounce(debounce_key, debounce_period_sec, user_input)
```

See the [debouncing reference](../reference/contexts.md#debouncing) for more details.


## Coroutine (Async) Workflows

Coroutines (functions defined with `async def`, also known as async functions) can also be DBOS workflows.
Coroutine workflows may invoke [coroutine steps](./step-tutorial.md#coroutine-steps) via [await expressions](https://docs.python.org/3/reference/expressions.html#await).
You should start coroutine workflows using [`DBOS.start_workflow_async`](../reference/contexts.md#start_workflow_async) and enqueue them using [`DBOS.enqueue_workflow_async`](../reference/contexts.md#enqueue_workflow_async).
Calling a coroutine workflow or starting it with `DBOS.start_workflow_async` always runs it in the same event loop as its caller, but a workflow enqueued with `DBOS.enqueue_workflow_async` is started by DBOS in the event loop in which `DBOS.launch()` was called (if that loop is still running) or otherwise in a separate background event loop.
Additionally, coroutine workflows should use the asynchronous versions of the workflow [communication](./workflow-communication.md) context methods.


```python
@DBOS.step()
async def example_step():
    async with aiohttp.ClientSession() as session:
        async with session.get("https://example.com") as response:
            return await response.text()

@DBOS.workflow()
async def example_workflow(friend: str):
    await DBOS.sleep_async(10)
    body = await example_step()
    return body
```

### Running Async Steps In Parallel

Initiating several concurrent steps in an `async` workflow, followed by awaiting them with
`asyncio.gather(..., return_exceptions=True)`, is valid as long as the steps are started
in a **deterministic order**. For example, the following is allowed:

```python
    # Start steps in a deterministic order (step1, step2, step3, step4),
    # then await them all together.
    # Collects exceptions instead of raising immediately
    results = await asyncio.gather(
        step1("arg1"),
        step2("arg2"),
        step3("arg3"),
        step4("arg4"),
        return_exceptions=True,
    )
    return results
```

This is allowed because each step is started in a well-defined sequence before awaiting.

By contrast, the following is not allowed:
```python
    async def seq_a():
        await step1("arg1")
        await step2("arg3")

    async def seq_b():
        await step3("arg2")
        await step4("arg4")

    results = await asyncio.gather(seq_a(), seq_b(), return_exceptions=True)
    return results
```

Here, `step2` and `step4` may be started in either order since their execution depends on
the relative time taken by `step1` and `step3`.

To run sequences of steps concurrently in a single workflow, reserve their step IDs in a deterministic order with [`DBOS.reserve_step`](../reference/contexts.md#reserve_step), then run each step from its reservation.
Each step is recorded at its reserved position in the workflow's history, no matter when it actually starts:

```python
    # Reserve step IDs in a deterministic order before starting any concurrent work
    r1, r2, r3, r4 = [DBOS.reserve_step() for _ in range(4)]

    async def seq_a():
        await r1.run_async(None, step1, "arg1")
        await r2.run_async(None, step2, "arg2")

    async def seq_b():
        await r3.run_async(None, step3, "arg3")
        await r4.run_async(None, step4, "arg4")

    results = await asyncio.gather(seq_a(), seq_b(), return_exceptions=True)
    return results
```

Alternatively, run each sequence of operations in a child workflow and await their results.

For proper error handling, when using `asyncio.gather()`, specify `return_exceptions=True`.
Without `return_exceptions=True`, `gather` will raise any exception immediately
and stop awaiting the rest of the tasks. If one of the remaining tasks later fails, its
exception may go unobserved. Instead, prefer `asyncio.gather(..., return_exceptions=True)`,
which safely waits for all tasks to complete and reports their outcomes.

You can also use [`DBOS.asyncio_wait`](../reference/contexts.md#asyncio_wait), a durable wrapper around [`asyncio.wait`](https://docs.python.org/3/library/asyncio-task.html#asyncio.wait), to process tasks as they complete:

```python
    pending = [
        step1("arg1"),
        step2("arg2"),
        step3("arg3"),
        step4("arg4"),
    ]

    # Process each result as it completes
    while pending:
        done, pending = await DBOS.asyncio_wait(
            pending, return_when=asyncio.FIRST_COMPLETED
        )
        for task in done:
            result = task.result()
            DBOS.logger.info(f"Completed with result: {result}")
```

## Workflows in Classes

You can use static methods and class methods of any class as workflows and steps.
A class that contains workflows must be decorated with [`@DBOS.dbos_class`](../reference/decorators.md#dbos_class).

To use an instance method as a workflow, the class must also inherit from [`DBOSConfiguredInstance`](../reference/decorators.md#dbosconfiguredinstance), and each instance must have a unique `config_name`:

```python
@DBOS.dbos_class()
class URLFetcher(DBOSConfiguredInstance):
    def __init__(self, url: str):
        self.url = url
        super().__init__(config_name=url)

    @DBOS.workflow()
    def fetch_workflow(self):
        return self.fetch_url()

    @DBOS.step()
    def fetch_url(self):
        return requests.get(self.url).text

# Create every instance before DBOS.launch()
example_fetcher = URLFetcher("https://example.com")
```

DBOS records each workflow's `config_name` so that it can recover the workflow on the right instance.
For this to work, you must create all instances before calling `DBOS.launch()`.
You can't schedule workflows that are methods on configured instances.

To build long-lived objects whose instances are created on demand and keep their state in Postgres, such as AI agents, use [durable objects](./durable-objects.md) instead.

## Workflow Guarantees

Workflows provide the following guarantees.
These guarantees assume that the application and database may crash and go offline at any point in time, but are always restarted and return online.

1.  Workflows always run to completion.  If a DBOS process is interrupted while executing a workflow and restarts, it resumes the workflow from the last completed step.
2.  [Steps](./step-tutorial.md) are tried _at least once_ but are never re-executed after they complete.  If a failure occurs inside a step, the step may be retried, but once a step has completed, it will never be re-executed.
3.  [Transactions](./transaction-tutorial.md) commit _exactly once_.  Once a workflow commits a transaction, it will never retry that transaction.

If an exception is thrown from a workflow, the workflow terminates&mdash;DBOS records the exception, sets the workflow status to `ERROR`, and does not recover the workflow.
This is because uncaught exceptions are assumed to be nonrecoverable.
If your workflow performs operations that may transiently fail (for example, sending HTTP requests to unreliable services), those should be performed in [steps with configured retries](./step-tutorial.md#configurable-retries).
DBOS provides [tooling](./workflow-management.md) to help you identify failed workflows and examine the specific uncaught exceptions.
