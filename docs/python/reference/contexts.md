---
sidebar_position: 30
title: DBOS Methods & Variables
title_meta: DBOS Python Methods API Reference
description: API reference for the DBOS Python methods that start and manage workflows, send messages, publish events, sleep durably, and create schedules.
---

DBOS provides a number of useful context methods and variables.
All are accessed through the syntax `DBOS.<method>` and can only be used once a DBOS class object has been initialized.

## Context Methods

### start_workflow

```python
DBOS.start_workflow(
    func: Callable[P, R],
    *args: P.args,
    **kwargs: P.kwargs,
) -> WorkflowHandle[R]
```

Start a workflow in the background and return a [handle](./workflow_handles.md) to it.
The `DBOS.start_workflow` method resolves after the handle is durably created; at this point the workflow is guaranteed to run to completion even if the app is interrupted.

**Example syntax:**

```python
@DBOS.workflow()
def example_workflow(var1: str, var2: str):
    DBOS.logger.info("I am a workflow")

# Start example_workflow in the background
handle: WorkflowHandle = DBOS.start_workflow(example_workflow, "var1", "var2")
```

### start_workflow_async

```python
DBOS.start_workflow_async(
    func: Callable[P, Coroutine[Any, Any, R]],
    *args: P.args,
    **kwargs: P.kwargs,
) -> Coroutine[Any, Any, WorkflowHandleAsync[R]]
```

Start an asynchronous workflow and return a [handle](./workflow_handles.md) to it.
The `DBOS.start_workflow_async` method resolves after the handle is durably created; at this point the workflow is guaranteed to run to completion even if the app is interrupted.
The workflow started with `DBOS.start_workflow_async` runs in the same event loop as its caller.

**Example syntax:**

```python
@DBOS.workflow()
async def example_workflow(var1: str, var2: str):
    DBOS.logger.info("I am a workflow")

# Start example_workflow
handle: WorkflowHandleAsync = await DBOS.start_workflow_async(example_workflow, "var1", "var2")
```

### wait_first

```python
DBOS.wait_first(
    handles: List[WorkflowHandle[Any]],
    *,
    polling_interval_sec: float = 1.0,
    suspend: bool = False,
) -> WorkflowHandle[Any]
```

Wait for any one of the given workflow handles to complete and return the first completed handle.
This is useful when you have multiple concurrent workflows and want to process results as they complete.

**Parameters:**
- **handles**: A non-empty list of workflow handles to wait on. Raises `ValueError` if the list is empty or contains duplicate workflow IDs.
- **polling_interval_sec**: The interval (in seconds) at which DBOS polls the database. Defaults to `1.0`.
- **suspend**: If `True`, a call from within a workflow that has to wait [suspends the calling workflow](../tutorials/workflow-tutorial.md#suspending-workflows) until the first of the workflows completes, instead of keeping it in memory. Requires [`suspend_mode`](./configuration.md#dbos-transact-enterprise-settings) and the DBOS Enterprise Extensions. Defaults to `False`.

See the [queue tutorial](../tutorials/queue-tutorial.md#queue-example) for an example.

### wait_first_async

```python
DBOS.wait_first_async(
    handles: List[WorkflowHandleAsync[Any]],
    *,
    polling_interval_sec: float = 1.0,
    suspend: bool = False,
) -> Coroutine[Any, Any, WorkflowHandleAsync[Any]]
```

Async version of [`wait_first`](#wait_first).
Wait for any one of the given async workflow handles to complete and return the first completed handle.

### send

```python
DBOS.send(
    destination_id: str,
    message: Any,
    topic: Optional[str] = None,
    *,
    idempotency_key: Optional[str] = None,
    serialization_type: Optional[WorkflowSerializationFormat] = WorkflowSerializationFormat.DEFAULT,
    send_to_forks: bool = False,
    shard_key: Optional[str] = None,
) -> None
```

Send a message to the workflow identified by `destination_id`.
Messages can optionally be associated with a topic.
The `send` function should not be used in [coroutine workflows](../tutorials/workflow-tutorial.md#coroutine-async-workflows), [`send_async`](#send_async) should be used instead.

**Parameters:**
- `destination_id`: The workflow to which to send the message.
- `message`: The message to send. Must be serializable.
- `topic`: A topic with which to associate the message. Messages are enqueued per-topic on the receiver.
- `idempotency_key`: If an idempotency key is set, the message will only be sent once to each destination no matter how many times `DBOS.send` is called with this key. The key is scoped per destination workflow.
- `serialization_type`: The [serialization format](#serialization-strategy) to use for this message. Defaults to `WorkflowSerializationFormat.DEFAULT`.
- `send_to_forks`: If `True`, also deliver the message to every workflow recursively [forked](#fork_workflow) from `destination_id` (forks, forks of forks, and so on) that exists at send time. Defaults to `False`.
- `shard_key`: The destination workflow's [shard key](../tutorials/sharding.md).

### send_async

```python
DBOS.send_async(
    destination_id: str,
    message: Any,
    topic: Optional[str] = None,
    *,
    idempotency_key: Optional[str] = None,
    serialization_type: Optional[WorkflowSerializationFormat] = WorkflowSerializationFormat.DEFAULT,
    send_to_forks: bool = False,
) -> Coroutine[Any, Any, None]
```

Coroutine version of [`send`](#send)

### send_bulk

```python
DBOS.send_bulk(
    messages: List[SendMessage],
    *,
    serialization_type: Optional[WorkflowSerializationFormat] = WorkflowSerializationFormat.DEFAULT,
    send_to_forks: bool = False,
) -> None
```

Send many messages to workflow executions in a single transaction.
Each message is described by a `SendMessage` object specifying its destination, payload, and optional topic and idempotency key:

```python
@dataclass
class SendMessage:
    # The workflow to which to send the message
    destination_id: str
    # The message to send. Must be serializable.
    message: Any
    # A topic with which to associate the message. Messages are enqueued per-topic on the receiver.
    topic: Optional[str] = None
    # If set, the message is sent only once per destination no matter how many times it is submitted with this key.
    idempotency_key: Optional[str] = None
    # The destination workflow's shard key
    shard_key: Optional[str] = None
```

The send is atomic: if any message cannot be delivered (for example, its destination workflow does not exist), the entire batch is rolled back and no messages are sent.
The `send_bulk` function should not be used in [coroutine workflows](../tutorials/workflow-tutorial.md#coroutine-async-workflows), [`send_bulk_async`](#send_bulk_async) should be used instead.

**Parameters:**
- `messages`: The list of `SendMessage` objects to send. Two messages in the same call may not share an idempotency key.
- `serialization_type`: The [serialization format](#serialization-strategy) to use for these messages. Defaults to `WorkflowSerializationFormat.DEFAULT`.
- `send_to_forks`: If `True`, every message is also delivered to all workflows recursively [forked](#fork_workflow) from its destination. Defaults to `False`.

### send_bulk_async

```python
DBOS.send_bulk_async(
    messages: List[SendMessage],
    *,
    serialization_type: Optional[WorkflowSerializationFormat] = WorkflowSerializationFormat.DEFAULT,
    send_to_forks: bool = False,
) -> Coroutine[Any, Any, None]
```

Coroutine version of [`send_bulk`](#send_bulk)

### recv

```python
DBOS.recv(
    topic: Optional[str] = None,
    timeout_seconds: float = 60,
    *,
    suspend: bool = False,
) -> Any
```

Receive and return a message sent to this workflow.
Can only be called from within a workflow.
Messages are dequeued first-in, first-out from a queue associated with the topic.
Calls to `recv` wait for the next message in the queue, returning `None` if the wait times out.
If no topic is specified, `recv` can only access messages sent without a topic.
The `recv` function should not be used in [coroutine workflows](../tutorials/workflow-tutorial.md#coroutine-async-workflows), [`recv_async`](#recv_async) should be used instead.

**Parameters:**
- `topic`: A topic queue on which to wait.
- `timeout_seconds`: A timeout in seconds. If the wait times out, return `None`.
- `suspend`: If `True`, a `recv` that has to wait [suspends the workflow](../tutorials/workflow-tutorial.md#suspending-workflows) instead of keeping it in memory. Requires [`suspend_mode`](./configuration.md#dbos-transact-enterprise-settings) and the DBOS Enterprise Extensions. Defaults to `False`.

**Returns:**
- The first message enqueued on the input topic, or `None` if the wait times out.

### recv_async

```python
DBOS.recv_async(
    topic: Optional[str] = None,
    timeout_seconds: float = 60,
    *,
    suspend: bool = False,
) -> Coroutine[Any, Any, Any]
```

Coroutine version of [`recv`](#recv)

### set_event

```python
DBOS.set_event(
    key: str,
    value: Any,
    *,
    serialization_type: WorkflowSerializationFormat = WorkflowSerializationFormat.DEFAULT,
) -> None
```

Create and associate with this workflow an event with key `key` and value `value`.
If the event already exists, update its value.
Can only be called from within a workflow or its steps.
The `set_event` function should not be used in [coroutine workflows](../tutorials/workflow-tutorial.md#coroutine-async-workflows), `set_event_async` should be used instead.

**Parameters:**
- `key`: The key of the event.
- `value`: The value of the event. Must be serializable.
- `serialization_type`: The [serialization format](#serialization-strategy) to use for this event. Defaults to `WorkflowSerializationFormat.DEFAULT`.

### set_event_async

```python
DBOS.set_event_async(
    key: str,
    value: Any,
    *,
    serialization_type: WorkflowSerializationFormat = WorkflowSerializationFormat.DEFAULT,
) -> Coroutine[Any, Any, None]
```

Coroutine version of [`set_event`](#set_event)

### get_event

```python
DBOS.get_event(
    workflow_id: str,
    key: str,
    timeout_seconds: float = 60,
    *,
    shard_key: Optional[str] = None,
) -> Any
```

Retrieve the latest value of an event published by the workflow identified by `workflow_id` to the key `key`.
If the event does not yet exist, wait for it to be published, returning `None` if the wait times out.
The `get_event` function should not be used in [coroutine workflows](../tutorials/workflow-tutorial.md#coroutine-async-workflows), [`get_event_async`](#get_event_async) should be used instead.

**Parameters:**
- `workflow_id`: The identifier of the workflow whose events to retrieve.
- `key`: The key of the event to retrieve.
- `timeout_seconds`: A timeout in seconds. If the wait times out, return `None`.
- `shard_key`: The workflow's [shard key](../tutorials/sharding.md).

**Returns:**
- The value of the event published by `workflow_id` with name `key`, or `None` if the wait times out.

### get_event_async

```python
DBOS.get_event_async(
    workflow_id: str,
    key: str,
    timeout_seconds: float = 60,
) -> Coroutine[Any, Any, Any]
```

Coroutine version of [`get_event`](#get_event)

### get_all_events

```python
DBOS.get_all_events(
    workflow_id: str,
    *,
    shard_key: Optional[str] = None,
) -> Dict[str, Any]
```

Retrieve the latest values of all events published by `workflow_id`.

**Parameters:**
- `workflow_id`: The identifier of the workflow whose events to retrieve.
- `shard_key`: The workflow's [shard key](../tutorials/sharding.md).

### get_all_events_async

```python
DBOS.get_all_events_async(
    workflow_id: str
) -> Coroutine[Any, Any, Dict[str, Any]]
```

Coroutine version of [`get_all_events`](#get_all_events).


### sleep

```python
DBOS.sleep(
    seconds: float,
    *,
    suspend: bool = False,
) -> None
```

Sleep for the given number of seconds.
May only be called from within a workflow.
This sleep is durable&mdash;it records its intended wake-up time in the database so if it is interrupted and recovers, it still wakes up at the intended time.
The `sleep` function should not be used in [coroutine workflows](../tutorials/workflow-tutorial.md#coroutine-async-workflows), [`sleep_async`](#sleep_async) should be used instead.

**Parameters:**
- `seconds`: The number of seconds to sleep.
- `suspend`: If `True`, the sleep [suspends the workflow](../tutorials/workflow-tutorial.md#suspending-workflows) instead of keeping it in memory. Requires [`suspend_mode`](./configuration.md#dbos-transact-enterprise-settings) and the DBOS Enterprise Extensions. A sleep of at most one second does not suspend. Defaults to `False`.

### sleep_async

```python
DBOS.sleep_async(
    seconds: float,
    *,
    suspend: bool = False,
) -> Coroutine[Any, Any, None]
```

Coroutine version of [`sleep`](#sleep)

### asyncio_wait

```python
DBOS.asyncio_wait(
    fs: List[Awaitable[Any]],
    *,
    timeout: Optional[float] = None,
    return_when: str = asyncio.ALL_COMPLETED,
) -> Coroutine[Any, Any, tuple[set[asyncio.Task[Any]], set[asyncio.Task[Any]]]]
```

A durable wrapper around [`asyncio.wait`](https://docs.python.org/3/library/asyncio-task.html#asyncio.wait) with the same interface and semantics.
It checkpoints which futures are done vs. pending so the result is deterministic during workflow recovery.

When called outside a workflow, it falls back to regular `asyncio.wait`.

**Parameters:**
- **fs**: A list of awaitables (coroutines, tasks, or futures) to wait on.
- **timeout**: Maximum number of seconds to wait. If `None` (the default), wait until the `return_when` condition is met.
- **return_when**: Controls when the function returns. Must be one of the following constants:
  - `asyncio.FIRST_COMPLETED`: The function will return when any future finishes or is cancelled.
  - `asyncio.FIRST_EXCEPTION`: The function will return when any future finishes by raising an exception. If no future raises an exception then it is equivalent to `ALL_COMPLETED`.
  - `asyncio.ALL_COMPLETED`: The function will return when all futures finish or are cancelled. This is the default.

**Returns:** Two sets of Tasks/Futures: `(done, pending)`. The `done` set contains futures that completed (finished or were cancelled) before the function returned. The `pending` set contains futures that are still running.

See the [`asyncio.wait` documentation](https://docs.python.org/3/library/asyncio-task.html#asyncio.wait) for full details.

### run_step

```python
DBOS.run_step(
    dbos_step_options: Optional[StepOptions],
    func: Callable[P, R],
    *args: P.args,
    **kwargs: P.kwargs,
) -> R:
```

Runs the provided `func` function (or lambda) as a checkpointed DBOS [step](../tutorials/step-tutorial.md).  `args` and `kwargs` will be passed to `func`.

The `StepOptions` object has the following fields.  All fields are optional.

```python
class StepOptions(TypedDict, total=False):
    """
    Configuration options for steps.

    Attributes:
        name:
            Optional name for the step.
            If not provided, the function's name will be used.

        retries_allowed:
            Whether the step should be retried on failure.

        interval_seconds:
            Initial delay (in seconds) between retry attempts.

        max_attempts:
            Maximum number of attempts before the step is
            considered failed.

        backoff_rate:
            Multiplier applied to `interval_seconds` after
            each failed attempt (e.g. 2.0 = exponential backoff).

        max_interval_seconds:
            Maximum delay (in seconds) between retry attempts.
            Defaults to 3600 (one hour).

        should_retry:
            Optional predicate called with a raised exception to decide
            whether the step should be retried. If it returns False (or
            an awaitable resolving to False), the exception is re-raised
            immediately without further retries. Async validators are
            only supported for async steps.

        durable_retries:
            If True, checkpoint every attempt and make each wait between
            attempts a durable sleep, so a recovered workflow resumes the
            step from its latest attempt. Requires retries_allowed=True.
            Every exception the step raises must be serializable.

        preemptible:
            If True, cancel the (async) step if its workflow is cancelled.
            Only supported for async steps.

        timeout_seconds:
            If set, cancel the (async) step and raise DBOSStepTimeoutError if it
            runs for longer than this many seconds. Only supported for async
            steps. Each retry attempt gets a fresh timeout. Inert outside a
            workflow, where the step runs as a normal function call.
    """

    name: Optional[str]
    retries_allowed: bool
    interval_seconds: float
    max_attempts: int
    backoff_rate: float
    max_interval_seconds: float
    should_retry: Optional[Callable[[BaseException], Union[bool, Awaitable[bool]]]]
    durable_retries: bool
    preemptible: bool
    timeout_seconds: Optional[float]
```

### run_step_async

Version of [`run_step`](#run_step) to be called from `async` contexts.

### reserve_step

```python
DBOS.reserve_step() -> StepReservation
```

```python
class StepReservation:
    step_id: int

    def run(
        self,
        dbos_step_options: Optional[StepOptions],
        func: Callable[P, R],
        *args: P.args,
        **kwargs: P.kwargs,
    ) -> R

    async def run_async(
        self,
        dbos_step_options: Optional[StepOptions],
        func: Callable[P, R],
        *args: P.args,
        **kwargs: P.kwargs,
    ) -> R
```

Reserve the next step ID in the current workflow, so a step can run at that position in the workflow's history later.
Use this when steps in an `async` workflow would otherwise start in a nondeterministic order.
Must be called from a workflow, outside of any step.

Run the reserved step with `run` or `run_async`, which take the same arguments as [`run_step`](#run_step) and [`run_step_async`](#run_step_async).
Each reservation can be used only once.
A reservation holds a single step ID, so it can't run a step with `durable_retries`.
If a reservation is never used, its step ID is left unused, which is safe and does not affect recovery.

**Example:**

```python
@DBOS.workflow()
async def example_workflow():
    first = DBOS.reserve_step()
    second = DBOS.reserve_step()
    # second's step may start before first's, but is always recorded after it
    async def run_second():
        return await second.run_async(None, step_two)
    task = asyncio.create_task(run_second())
    result_one = await first.run_async(None, step_one)
    result_two = await task
    return result_one, result_two
```

### get_result

```python
DBOS.get_result(
    workflow_id: str,
    *,
    shard_key: Optional[str] = None,
    suspend: bool = False,
) -> Optional[Any]
```

Wait for the workflow identified by `workflow_id` to complete, and return its result.  This is similar to calling [`get_result`](./workflow_handles.md#get_result) on a [WorkflowHandle](./workflow_handles.md), but is a single step that does not require a handle.

**Parameters:**
- `workflow_id`: The identifier of the workflow whose result to return.
- `shard_key`: The workflow's [shard key](../tutorials/sharding.md).
- `suspend`: If `True`, a call from within a workflow that has to wait [suspends the calling workflow](../tutorials/workflow-tutorial.md#suspending-workflows) until the awaited workflow completes, instead of keeping it in memory. Requires [`suspend_mode`](./configuration.md#dbos-transact-enterprise-settings) and the DBOS Enterprise Extensions. Defaults to `False`.

**Returns:**
- The result of the workflow, or throws an exception if the workflow threw an exception.

### get_result_async

```python
DBOS.get_result_async(
    workflow_id: str,
    *,
    shard_key: Optional[str] = None,
    suspend: bool = False,
) -> Coroutine[Any, Any, Optional[Any]]
```

Coroutine version of [`get_result`](#get_result).

### get_workflow_status

```python
DBOS.get_workflow_status(
    workflow_id: str,
    *,
    shard_key: Optional[str] = None,
) -> Optional[WorkflowStatus]
```

Retrieve the status of a workflow by its ID.
Returns `None` if no workflow with the given ID exists.

**Parameters:**
- `workflow_id`: The identifier of the workflow whose status to retrieve.
- `shard_key`: The workflow's [shard key](../tutorials/sharding.md).

**Returns:**
- The [`WorkflowStatus`](#workflow-status) of the workflow, or `None` if not found.

### get_workflow_status_async

```python
DBOS.get_workflow_status_async(
    workflow_id: str,
) -> Coroutine[Any, Any, Optional[WorkflowStatus]]
```

Coroutine version of [`get_workflow_status`](#get_workflow_status).

### retrieve_workflow

```python
DBOS.retrieve_workflow(
    workflow_id: str,
    existing_workflow: bool = True,
    *,
    shard_key: Optional[str] = None,
) -> WorkflowHandle[R]
```

Retrieve the [handle](./workflow_handles.md) of a workflow with identity `workflow_id`.


**Parameters:**
- `workflow_id`: The identifier of the workflow whose handle to retrieve.
- `existing_workflow`: Whether to throw an exception (`DBOSNonExistentWorkflowError`) if the workflow does not yet exist. If set to `False`, return a handle immediately without checking whether the workflow exists; calling `get_result` on the handle waits for the workflow to be created and complete.
- `shard_key`: The workflow's [shard key](../tutorials/sharding.md).

**Returns:**
- The [handle](./workflow_handles.md) of the workflow whose ID is `workflow_id`.

### retrieve_workflow_async

```python
DBOS.retrieve_workflow_async(
    workflow_id: str,
    existing_workflow: bool = True,
) -> Coroutine[Any, Any, WorkflowHandleAsync[R]]
```

Coroutine version of [`DBOS.retrieve_workflow`](#retrieve_workflow), retrieving an async workflow handle.

### write_stream

```python
DBOS.write_stream(
    key: str,
    value: Any,
    *,
    serialization_type: WorkflowSerializationFormat = WorkflowSerializationFormat.DEFAULT,
) -> None
```

Write a value to a stream.
Can only be called from within a workflow or its steps.
The `write_stream` function should not be used in [coroutine workflows](../tutorials/workflow-tutorial.md#coroutine-async-workflows), [`write_stream_async`](#write_stream_async) should be used instead.

**Parameters:**
- `key`: The stream key / name within the workflow
- `value`: A serializable value to write to the stream
- `serialization_type`: The [serialization format](#serialization-strategy) to use for this value. Defaults to `WorkflowSerializationFormat.DEFAULT`.

### write_stream_async

```python
DBOS.write_stream_async(
    key: str,
    value: Any,
    *,
    serialization_type: WorkflowSerializationFormat = WorkflowSerializationFormat.DEFAULT,
) -> Coroutine[Any, Any, None]
```

Coroutine version of [`write_stream`](#write_stream)

### close_stream

```python
DBOS.close_stream(
    key: str
) -> None
```

Close a stream identified by a key.
After this is called, readers stop at the close, so any value written to the stream afterward is never read.
Can only be called from within a workflow or its steps.
The `close_stream` function should not be used in [coroutine workflows](../tutorials/workflow-tutorial.md#coroutine-async-workflows), [`close_stream_async`](#close_stream_async) should be used instead.

**Parameters:**
- `key`: The stream key / name within the workflow

### close_stream_async

```python
DBOS.close_stream_async(
    key: str
) -> Coroutine[Any, Any, None]
```

Coroutine version of [`close_stream`](#close_stream)

### read_stream

```python
DBOS.read_stream(
    workflow_id: str,
    key: str,
    *,
    offset: int = 0,
    polling_interval_sec: Optional[float] = None,
    timeout_seconds: Optional[float] = None,
    shard_key: Optional[str] = None,
) -> Generator[Any, Any, None]
```

Read values from a stream as a generator.

This function reads values from a stream identified by the workflow_id and key,
yielding each value in order until the stream is closed or the workflow terminates.

**Parameters:**
- `workflow_id`: The workflow instance ID that owns the stream
- `key`: The stream key / name within the workflow
- `offset`: The offset to start reading from. Defaults to `0`, the start of the stream. A higher offset skips that many values from the beginning of the stream.
- `polling_interval_sec`: Polling interval in seconds when waiting for new values when not using LISTEN/NOTIFY. Must be at least `0.001`. Defaults to the configured [`notification_listener_polling_interval_sec`](./configuration.md#database-connection-settings) (`1.0` if not configured).
- `timeout_seconds`: How long to wait for **each** value before raising `DBOSStreamTimeoutError`. The clock restarts every time a value is delivered, so this bounds the gap between values, not the total duration of the read. Defaults to `None`, waiting indefinitely.
- `shard_key`: The workflow's [shard key](../tutorials/sharding.md).

**Yields:**
- Each value in the stream until the stream is closed

**Raises:**
- `DBOSStreamTimeoutError`: If `timeout_seconds` passes without a value arriving.
- `DBOSNonExistentWorkflowError`: If no workflow with ID `workflow_id` exists.

**Example syntax:**

```python
for value in DBOS.read_stream(workflow_id, example_key):
    print(f"Received: {value}")
```

When called from workflow code, each value read is checkpointed to the database as a step, so a replayed workflow re-yields the values it originally read instead of re-reading a stream that may have advanced since.

### read_stream_async

```python
DBOS.read_stream_async(
    workflow_id: str,
    key: str,
    *,
    offset: int = 0,
    polling_interval_sec: Optional[float] = None,
    timeout_seconds: Optional[float] = None,
) -> AsyncGenerator[Any, None]
```

Coroutine version of [`read_stream`](#read_stream), returning an async generator.

**Example syntax:**

```python
async for value in DBOS.read_stream_async(workflow_id, example_key):
    print(f"Received: {value}")
```

### read_stream_offset

```python
DBOS.read_stream_offset(
    workflow_id: str,
    key: str,
    offset: int,
    *,
    polling_interval_sec: Optional[float] = None,
    timeout_seconds: Optional[float] = None,
    shard_key: Optional[str] = None,
) -> Any
```

Read the single value at one offset of a stream, waiting for it to be written.
Use this when you want one specific value instead of iterating the whole stream&mdash;for example, to resume from where a previous reader left off.

**Parameters:**
- `workflow_id`: The workflow instance ID that owns the stream
- `key`: The stream key / name within the workflow
- `offset`: The offset to read
- `polling_interval_sec`: Polling interval in seconds when waiting for the value when not using LISTEN/NOTIFY. Must be at least `0.001`. Defaults to the configured [`notification_listener_polling_interval_sec`](./configuration.md#database-connection-settings) (`1.0` if not configured).
- `timeout_seconds`: How long to wait for the value before raising `DBOSStreamTimeoutError`. Defaults to `None`, waiting indefinitely.
- `shard_key`: The workflow's [shard key](../tutorials/sharding.md).

**Returns:**
- The value at the offset

**Raises:**
- `DBOSStreamTimeoutError`: If `timeout_seconds` passes, or if the stream ends before reaching `offset` (no value will ever arrive at that offset).
- `DBOSNonExistentWorkflowError`: If no workflow with ID `workflow_id` exists.

**Example syntax:**

```python
from dbos import error as dboserror

try:
    value = DBOS.read_stream_offset(workflow_id, example_key, 5, timeout_seconds=30)
except dboserror.DBOSStreamTimeoutError:
    ...
```

Like [`read_stream`](#read_stream), a value read from workflow code is checkpointed to the database as a step.

### read_stream_offset_async

```python
DBOS.read_stream_offset_async(
    workflow_id: str,
    key: str,
    offset: int,
    *,
    polling_interval_sec: Optional[float] = None,
    timeout_seconds: Optional[float] = None,
) -> Coroutine[Any, Any, Any]
```

Coroutine version of [`read_stream_offset`](#read_stream_offset).

### store_external_object

```python
DBOS.store_external_object(
    value: T,
    *,
    owner_workflow_id: Optional[str] = None,
    serialization_type: Optional[WorkflowSerializationFormat] = WorkflowSerializationFormat.DEFAULT,
    key: Optional[str] = None,
    shard_key: Optional[str] = None,
    store_id: Optional[str] = None,
    cache: bool = True,
) -> ExternalObjectRef[T]
```

Upload a value to an [external store](../tutorials/external-storage.md) and return a reference to it.
From workflow code, the upload runs as a step.
Requires [`external_stores`](./configuration.md#dbos-transact-enterprise-settings) and the DBOS Enterprise Extensions.

**Parameters:**
- `value`: The value to store. A `bytes` value is stored as is, without serialization.
- `owner_workflow_id`: The workflow that owns the object, which is deleted some time after its owner is. Defaults to the calling workflow. Required outside a workflow.
- `serialization_type`: The [serialization strategy](#serialization-strategy) for the value. Defaults to the calling workflow's. To load the object from another language, store `bytes` or use portable serialization.
- `key`: Names the object within its owner, so storing under the same key again overwrites it. Up to 512 characters in `/`-separated segments of letters, digits, `.`, `_`, `=`, or `-`, each starting with a letter or digit. Defaults to a new random key.
- `shard_key`: The owner's [shard key](../tutorials/sharding.md). Required on a sharded system database when storing outside the owner.
- `store_id`: The store to upload to. Required if several stores are configured.
- `cache`: Within a workflow, keep the stored object in memory until the workflow finishes, so later loads in this process skip the download. Defaults to `True`. Set to `False` for values too large to keep in memory. See [Caching](../tutorials/external-storage.md#caching).

**Returns:**
- An [`ExternalObjectRef`](#externalobjectref) to the stored object.

**Raises:**
- `DBOSExternalStoreNotConfiguredError`: If no external store is configured, or `store_id` names a store that isn't.
- `DBOSExternalStoreError`: If the store fails.

### store_external_object_async

```python
DBOS.store_external_object_async(
    value: T,
    *,
    owner_workflow_id: Optional[str] = None,
    serialization_type: Optional[WorkflowSerializationFormat] = WorkflowSerializationFormat.DEFAULT,
    key: Optional[str] = None,
    shard_key: Optional[str] = None,
    store_id: Optional[str] = None,
    cache: bool = True,
) -> Coroutine[Any, Any, ExternalObjectRef[T]]
```

Coroutine version of [`store_external_object`](#store_external_object)

### load_external_object

```python
DBOS.load_external_object(
    ref: ExternalObjectRef[T],
    *,
    cache: bool = True,
) -> T
```

Load the value an [external object](../tutorials/external-storage.md) reference points to.
May be called from a step or outside a workflow, but not from workflow code.

**Parameters:**
- `ref`: A reference returned by [`store_external_object`](#store_external_object).
- `cache`: Within a workflow, keep the downloaded object in memory until the workflow finishes, so later loads in this process skip the download. Defaults to `True`. An object that is already cached is read from memory either way. See [Caching](../tutorials/external-storage.md#caching).

**Returns:**
- The stored value.

**Raises:**
- `DBOSExternalStoreNotConfiguredError`: If the store the reference names isn't configured.
- `DBOSExternalObjectMissingError`: If the object no longer exists.
- `DBOSExternalObjectIntegrityError`: If the stored bytes don't match the reference.
- `DBOSExternalStoreError`: If the store fails.

### load_external_object_async

```python
DBOS.load_external_object_async(
    ref: ExternalObjectRef[T],
    *,
    cache: bool = True,
) -> Coroutine[Any, Any, T]
```

Coroutine version of [`load_external_object`](#load_external_object)

### ExternalObjectRef

```python
class ExternalObjectRef(TypedDict, Generic[T]):
    version: int
    store: str
    key: str
    size: int
    sha256: str
    serialization: str
    encoding: str
```

A small, serializable reference to an external object.
Treat it as opaque: return it from steps and workflows or pass it as a workflow input.

### ExternalStore

```python
class ExternalStore(Protocol):
    @property
    def store_id(self) -> str: ...
    def put(self, key: str, data: bytes) -> None: ...
    def get(self, key: str) -> bytes: ...
    def delete(self, keys: Sequence[str]) -> None: ...
```

Where external objects are stored.
See [Custom Stores](../tutorials/external-storage.md#custom-stores).
`get` must raise `KeyError` if no object has the key, and `delete` must ignore keys with no object.

### patch

```python
DBOS.patch(
    patch_name: str
) -> bool
```

Insert a patch marker at the current point in workflow history, returning `True` if it was successfully inserted (or this patch marker is already present) and `False` if a different checkpoint is already present at this point in history.
Used to safely upgrade workflow code, see the [patching tutorial](../tutorials/upgrading-workflows.md#patching) for more detail.
The `patch` function should not be used in [coroutine workflows](../tutorials/workflow-tutorial.md#coroutine-async-workflows), [`patch_async`](#patch_async) should be used instead.

**Parameters:**
- `patch_name`: The name to give the patch marker that will be inserted into workflow history.

### patch_async

```python
DBOS.patch_async(
    patch_name: str
) -> Coroutine[Any, Any, bool]
```

Coroutine version of [`DBOS.patch()`](#patch).

### deprecate_patch

```python
DBOS.deprecate_patch(
    patch_name: str
) -> bool
```

Safely bypass a patch marker at the current point in workflow history if present.
Always returns `True`.
Used to safely deprecate patches, see the [patching tutorial](../tutorials/upgrading-workflows.md#patching) for more detail.
The `deprecate_patch` function should not be used in [coroutine workflows](../tutorials/workflow-tutorial.md#coroutine-async-workflows), [`deprecate_patch_async`](#deprecate_patch_async) should be used instead.

**Parameters:**
- `patch_name`: The name of the patch marker to be bypassed.

### deprecate_patch_async

```python
DBOS.deprecate_patch_async(
    patch_name: str
) -> Coroutine[Any, Any, bool]
```
Coroutine version of [`DBOS.deprecate_patch()`](#deprecate_patch)

## Queue Management

Queues are persisted to the system database, so any DBOS process or [`DBOSClient`](./client.md) connected to the same system database can register, retrieve, and enqueue workflows on them.

### register_queue

```python
DBOS.register_queue(
    name: str,
    *,
    # Applied to the queue as a whole
    global_concurrency: Optional[int] = None,
    worker_concurrency: Optional[int] = None,
    limiter: Optional[QueueRateLimit] = None,
    # Applied to each partition separately
    partition_concurrency: Optional[int] = None,
    partition_worker_concurrency: Optional[int] = None,
    partition_limiter: Optional[QueueRateLimit] = None,
    polling_interval_sec: float = 1.0,
    on_conflict: QueueConflictResolution = "update_if_latest_version",
) -> Queue

QueueConflictResolution = Literal[
    "update_if_latest_version", "always_update", "never_update"
]
```

Register a [queue](./queues.md) and persist its configuration to the system database, returning the [`Queue`](./queues.md#class-dbosqueue).
DBOS must be launched before calling `register_queue`.
If the queue already exists in the database, the `on_conflict` parameter controls whether its configuration is overwritten.
If called from within a workflow, the operation is recorded as a step.

**Parameters:**
- `name`: The name of the queue. Must be unique among all queues in the system database, including those of other applications sharing it. Names starting with `_dbos_` are reserved for DBOS.
- `global_concurrency`: The maximum number of functions from this queue that may run concurrently across all DBOS processes. If not provided, any number of functions may run concurrently.
- `worker_concurrency`: The maximum number of functions from this queue that may run concurrently on a single DBOS process. Must be less than or equal to `global_concurrency`.
- `limiter`: A limit on the maximum number of functions which may be started in a given period.
- `partition_concurrency`: The maximum number of functions from any one [partition](../tutorials/queue-tutorial.md#partitioning-queues) of this queue that may run concurrently across all DBOS processes. Must be at least 1 and less than or equal to `global_concurrency`.
- `partition_worker_concurrency`: The maximum number of functions from any one partition of this queue that may run concurrently on a single DBOS process. Must be at least 1 and less than or equal to `partition_concurrency`, `worker_concurrency`, and `global_concurrency`.
- `partition_limiter`: A limit on the maximum number of functions which may be started from any one partition in a given period.
- `polling_interval_sec`: The minimum interval at which DBOS polls the database for new workflows on this queue. The actual interval includes random jitter and increases with backoff under contention, then scales back down when contention clears.
- `on_conflict`: How to behave when a queue with this name already exists in the system database:
  - `"update_if_latest_version"` (default): overwrite the existing configuration only if the running application is the latest registered [application version](#version-management). This prevents older versions in a rolling deploy from overwriting a newer configuration. `DBOS.launch()` registers new application versions.
  - `"always_update"`: always overwrite the existing configuration.
  - `"never_update"`: leave the existing configuration unchanged.

Setting any `partition_*` limit makes the queue [partitioned](../tutorials/queue-tutorial.md#partitioning-queues): every enqueue must supply a [`queue_partition_key`](./queues.md#setenqueueoptions), and [deduplication](../tutorials/queue-tutorial.md#deduplication) IDs are unique across all partitions.
The queue-wide limits (`global_concurrency`, `worker_concurrency`, and `limiter`) continue to apply across all partitions.

Queues are owned by the application (identified by its configured [`name`](./configuration.md#application-settings)) that registers them, and queue names are globally unique across all applications sharing a system database, so registering a queue whose name is owned by a different application raises an error regardless of `on_conflict`.

**Example syntax:**

```python
DBOS.register_queue("email", global_concurrency=10, limiter={"limit": 100, "period": 60})
```

### register_queue_async

```python
DBOS.register_queue_async(
    name: str,
    *,
    global_concurrency: Optional[int] = None,
    worker_concurrency: Optional[int] = None,
    limiter: Optional[QueueRateLimit] = None,
    partition_concurrency: Optional[int] = None,
    partition_worker_concurrency: Optional[int] = None,
    partition_limiter: Optional[QueueRateLimit] = None,
    polling_interval_sec: float = 1.0,
    on_conflict: QueueConflictResolution = "update_if_latest_version",
) -> Coroutine[Any, Any, Queue]
```

Coroutine version of [`register_queue`](#register_queue).

### retrieve_queue

```python
DBOS.retrieve_queue(name: str) -> Optional[Queue]
```

Retrieve a queue by name from the system database, or `None` if no queue with that name has been registered.

**Example syntax:**

```python
queue = DBOS.retrieve_queue("email")
if queue is not None:
    print(queue.global_concurrency)
```

### retrieve_queue_async

```python
DBOS.retrieve_queue_async(name: str) -> Coroutine[Any, Any, Optional[Queue]]
```

Coroutine version of [`retrieve_queue`](#retrieve_queue).

### list_queues

```python
DBOS.list_queues(
    *,
    application_name: Optional[Union[str, List[str]]] = None,
) -> List[Queue]
```

List all database-backed queues registered in the system database.
Returns an empty list if no queues have been registered.
If called from within a workflow, the operation is recorded as a step.

**Parameters:**
- `application_name`: List only queues owned by this application (or one of these applications). Queues owned by no application are always included. If unset, list only this application's queues.

**Example syntax:**

```python
for queue in DBOS.list_queues():
    print(queue.name, queue.global_concurrency)
```

### list_queues_async

```python
DBOS.list_queues_async(
    *,
    application_name: Optional[Union[str, List[str]]] = None,
) -> Coroutine[Any, Any, List[Queue]]
```

Coroutine version of [`list_queues`](#list_queues).

### wake_queue

```python
DBOS.wake_queue(name: str) -> None
```

Make this process poll a queue immediately instead of waiting for the queue's next polling interval.
Use this to [reduce the latency](../tutorials/queue-tutorial.md#waking-queues) of starting newly enqueued workflows.

This method returns immediately, without waiting for the poll.
It only wakes the current process, not other processes listening to the queue.
It may be called from within a workflow, but is not recorded as a step.

**Parameters:**
- `name`: The name of the queue to poll.

Raises a `DBOSException` if DBOS is not launched, if this process does not [listen](./dbos-class.md#listen_queues) to the queue, or if the system database is [sharded](../tutorials/sharding.md).

**Example syntax:**

```python
handle = DBOS.enqueue_workflow("email", send_email, "alice@example.com")
DBOS.wake_queue("email")
```

### enqueue_workflow

```python
DBOS.enqueue_workflow(
    queue_name: str,
    func: Callable[P, R],
    *args: P.args,
    **kwargs: P.kwargs,
) -> WorkflowHandle[R]
```

Enqueue a workflow on a queue and return a [handle](./workflow_handles.md) to it.
Equivalent to retrieving the queue by name and calling [`Queue.enqueue`](./queues.md#enqueue) on it.
The queue does not need to be registered at the time of the call: if no queue with `queue_name` exists yet, the workflow is durably recorded as `ENQUEUED` and starts running once the queue is registered and a worker becomes available.

**Example syntax:**

```python
@DBOS.workflow()
def send_email(to: str) -> None:
    ...

DBOS.register_queue("email", global_concurrency=10)
handle = DBOS.enqueue_workflow("email", send_email, "alice@example.com")
handle.get_result()
```

### enqueue_workflow_async

```python
DBOS.enqueue_workflow_async(
    queue_name: str,
    func: Callable[P, Coroutine[Any, Any, R]],
    *args: P.args,
    **kwargs: P.kwargs,
) -> Coroutine[Any, Any, WorkflowHandleAsync[R]]
```

Coroutine version of [`enqueue_workflow`](#enqueue_workflow).

### enqueue_workflow_with_options

```python
DBOS.enqueue_workflow_with_options(
    options: EnqueueOptions,
    *args: Any,
    **kwargs: Any,
) -> WorkflowHandle[Any]
```

Enqueue a workflow by name, without a reference to its function.
Takes the same [`EnqueueOptions`](./client.md#enqueue) as `DBOSClient.enqueue`, so the workflow may be implemented by another process or another application, as long as it shares this system database.
Can safely be called from inside a workflow: the enqueued workflow is recorded as a child of the calling workflow.

Unlike [`enqueue_workflow`](#enqueue_workflow), options are not validated against the local registry, and `app_version` is left unset unless given (an unset `app_version` is only dequeued by an executor running the latest registered application version).
The enqueued workflow is owned by this application unless the `application_name` option names another one, in which case that application dequeues and runs it.

### enqueue_workflow_with_options_async

```python
DBOS.enqueue_workflow_with_options_async(
    options: EnqueueOptions,
    *args: Any,
    **kwargs: Any,
) -> Coroutine[Any, Any, WorkflowHandleAsync[Any]]
```

Coroutine version of [`enqueue_workflow_with_options`](#enqueue_workflow_with_options).

### delete_queue

```python
DBOS.delete_queue(name: str) -> None
```

Delete a queue from the system database. No-op if no queue with that name exists.
If called from within a workflow, the operation is recorded as a step.

:::warning
Workflows already enqueued on a deleted queue can no longer be dequeued, executed, or recovered.
However, if a queue with the same name is later registered, it will dequeue the leftover workflows.
Do not rely on this: stale workflows unexpectedly resuming on a future queue is rarely the intended behavior.
Instead, cancel or drain pending workflows on the queue before deleting it.
:::

### delete_queue_async

```python
DBOS.delete_queue_async(name: str) -> Coroutine[Any, Any, None]
```

Coroutine version of [`delete_queue`](#delete_queue).

## Workflow Management Methods

### list_workflows
```python
def list_workflows(
    *,
    workflow_ids: Optional[List[str]] = None,
    status: Optional[Union[str, List[str]]] = None,
    start_time: Optional[str] = None,
    end_time: Optional[str] = None,
    completed_after: Optional[str] = None,
    completed_before: Optional[str] = None,
    dequeued_after: Optional[str] = None,
    dequeued_before: Optional[str] = None,
    name: Optional[Union[str, List[str]]] = None,
    app_version: Optional[Union[str, List[str]]] = None,
    forked_from: Optional[Union[str, List[str]]] = None,
    parent_workflow_id: Optional[Union[str, List[str]]] = None,
    user: Optional[Union[str, List[str]]] = None,
    queue_name: Optional[Union[str, List[str]]] = None,
    limit: Optional[int] = None,
    offset: Optional[int] = None,
    sort_desc: bool = False,
    workflow_id_prefix: Optional[Union[str, List[str]]] = None,
    load_input: bool = True,
    load_output: bool = True,
    executor_id: Optional[Union[str, List[str]]] = None,
    queues_only: bool = False,
    was_forked_from: Optional[bool] = None,
    is_fork: Optional[bool] = None,
    has_parent: Optional[bool] = None,
    attributes: Optional[Dict[str, Any]] = None,
    schedule_name: Optional[Union[str, List[str]]] = None,
    application_name: Optional[Union[str, List[str]]] = None,
    shard_key: Optional[Union[str, List[str]]] = None,
    parent_shard_key: Optional[Union[str, List[str]]] = None,
    object_name: Optional[Union[str, List[str]]] = None,
    object_id: Optional[Union[str, List[str]]] = None,
) -> List[WorkflowStatus]:
```

Retrieve a list of [`WorkflowStatus`](#workflow-status) of all workflows matching specified criteria.

**Parameters:**
- **workflow_ids**: Retrieve workflows with these IDs.
- **status**: Retrieve workflows with this status (or one of these statuses) (Must be `ENQUEUED`, `DELAYED`, `SUSPENDED`, `PENDING`, `SUCCESS`, `ERROR`, `CANCELLED`, or `MAX_RECOVERY_ATTEMPTS_EXCEEDED`)
- **start_time**: Retrieve workflows started after this (RFC 3339-compliant) timestamp.
- **end_time**: Retrieve workflows started before this (RFC 3339-compliant) timestamp.
- **completed_after**: Retrieve workflows that completed after this (RFC 3339-compliant) timestamp.
- **completed_before**: Retrieve workflows that completed before this (RFC 3339-compliant) timestamp.
- **dequeued_after**: Retrieve workflows that were dequeued after this (RFC 3339-compliant) timestamp.
- **dequeued_before**: Retrieve workflows that were dequeued before this (RFC 3339-compliant) timestamp.
- **name**: Retrieve workflows with this name (or one of these names).
- **app_version**: Retrieve workflows tagged with this application version (or one of these versions).
- **forked_from**: Retrieve workflows forked from this workflow ID (or one of these IDs).
- **parent_workflow_id**: Retrieve workflows that were started as children of this workflow (or one of these workflows).
- **user**: Retrieve workflows run by this authenticated user (or one of these users).
- **queue_name**: Retrieve workflows that were enqueued on this queue (or one of these queues).
- **limit**: Retrieve up to this many workflows.
- **offset**: Skip this many workflows from the results returned (for pagination).
- **sort_desc**: Whether to sort the results in descending (`True`) or ascending (`False`) order by workflow start time.
- **workflow_id_prefix**: Retrieve workflows whose IDs start with the specified string (or one of these strings).
- **load_input**: Whether to load and deserialize workflow inputs. Set to `False` to improve performance when inputs are not needed.
- **load_output**: Whether to load and deserialize workflow outputs. Set to `False` to improve performance when outputs are not needed.
- **executor_id**: Retrieve workflows with this executor ID (or one of these IDs).
- **queues_only**: If `True`, only retrieve workflows that are currently queued (status `DELAYED`, `ENQUEUED`, `SUSPENDED`, or `PENDING` and `queue_name` not null). Equivalent to using [`list_queued_workflows`](#list_queued_workflows).
- **was_forked_from**: If `True`, only retrieve workflows that have been forked from. If `False`, only retrieve workflows that have not been forked from.
- **is_fork**: If `True`, only retrieve workflows that were [forked](../tutorials/workflow-management.md#forking-workflows) from another workflow. If `False`, only retrieve workflows that are not forks.
- **has_parent**: If `True`, only retrieve workflows that have a parent workflow. If `False`, only retrieve workflows without a parent.
- **attributes**: Retrieve workflows whose [custom attributes](#setworkflowattributes) contain all the given key-value pairs (nested values are matched exactly). Only supported when using a Postgres system database; raises `DBOSException` on SQLite.
- **schedule_name**: Retrieve workflows that were enqueued by this [scheduled workflow](../tutorials/scheduled-workflows.md) (or one of these schedule names).
- **application_name**: Retrieve workflows owned by this application (or one of these applications). Workflows owned by no application are always included. If unset, retrieve only this application's workflows (or, if `workflow_ids` is set, workflows owned by any application).
- **shard_key**: Retrieve workflows under this [shard key](../tutorials/sharding.md) (or one of these shard keys).
- **parent_shard_key**: Retrieve workflows whose parent workflow is under this shard key (or one of these shard keys).
- **object_name**: Retrieve workflows that ran on a [durable object](../tutorials/durable-objects.md) of this type (or one of these types).
- **object_id**: Retrieve workflows that ran on a durable object with this object ID (or one of these IDs). Without `object_name`, matches objects of every type.

On a Postgres system database, this query is subject to the [`observability_query_timeout_sec`](./configuration.md#database-connection-settings) statement timeout (unless `workflow_ids` is set) and raises `DBOSQueryTimeoutError` if it exceeds it.

### list_workflows_async

Coroutine version of [`list_workflows`](#list_workflows).

### list_queued_workflows
```python
def list_queued_workflows(
    *,
    workflow_ids: Optional[List[str]] = None,
    status: Optional[Union[str, List[str]]] = None,
    start_time: Optional[str] = None,
    end_time: Optional[str] = None,
    completed_after: Optional[str] = None,
    completed_before: Optional[str] = None,
    dequeued_after: Optional[str] = None,
    dequeued_before: Optional[str] = None,
    name: Optional[Union[str, List[str]]] = None,
    app_version: Optional[Union[str, List[str]]] = None,
    forked_from: Optional[Union[str, List[str]]] = None,
    parent_workflow_id: Optional[Union[str, List[str]]] = None,
    user: Optional[Union[str, List[str]]] = None,
    queue_name: Optional[Union[str, List[str]]] = None,
    limit: Optional[int] = None,
    offset: Optional[int] = None,
    sort_desc: bool = False,
    workflow_id_prefix: Optional[Union[str, List[str]]] = None,
    load_input: bool = True,
    load_output: bool = True,
    executor_id: Optional[Union[str, List[str]]] = None,
    is_fork: Optional[bool] = None,
    has_parent: Optional[bool] = None,
    attributes: Optional[Dict[str, Any]] = None,
    application_name: Optional[Union[str, List[str]]] = None,
    shard_key: Optional[Union[str, List[str]]] = None,
    parent_shard_key: Optional[Union[str, List[str]]] = None,
    object_name: Optional[Union[str, List[str]]] = None,
    object_id: Optional[Union[str, List[str]]] = None,
) -> List[WorkflowStatus]:
```

Retrieve a list of [`WorkflowStatus`](#workflow-status) of all **queued** workflows (status `DELAYED`, `ENQUEUED`, `SUSPENDED`, or `PENDING` and `queue_name` not null) matching specified criteria.

**Parameters:**
- **workflow_ids**: Retrieve workflows with these IDs.
- **status**: Retrieve workflows with this status (or one of these statuses) (Must be `DELAYED`, `ENQUEUED`, `SUSPENDED`, or `PENDING`)
- **start_time**: Retrieve workflows enqueued after this (RFC 3339-compliant) timestamp.
- **end_time**: Retrieve workflows enqueued before this (RFC 3339-compliant) timestamp.
- **completed_after**: Retrieve workflows that completed after this (RFC 3339-compliant) timestamp.
- **completed_before**: Retrieve workflows that completed before this (RFC 3339-compliant) timestamp.
- **dequeued_after**: Retrieve workflows that were dequeued after this (RFC 3339-compliant) timestamp.
- **dequeued_before**: Retrieve workflows that were dequeued before this (RFC 3339-compliant) timestamp.
- **name**: Retrieve workflows with this name (or one of these names).
- **app_version**: Retrieve workflows tagged with this application version (or one of these versions).
- **forked_from**: Retrieve workflows forked from this workflow ID (or one of these IDs).
- **parent_workflow_id**: Retrieve workflows that were started as children of this workflow (or one of these workflows).
- **user**: Retrieve workflows run by this authenticated user (or one of these users).
- **queue_name**: Retrieve workflows running on this queue (or one of these queues).
- **limit**: Retrieve up to this many workflows.
- **offset**: Skip this many workflows from the results returned (for pagination).
- **sort_desc**: Whether to sort the results in descending (`True`) or ascending (`False`) order by workflow start time.
- **workflow_id_prefix**: Retrieve workflows whose IDs start with the specified string (or one of these strings).
- **load_input**: Whether to load and deserialize workflow inputs. Set to `False` to improve performance when inputs are not needed.
- **load_output**: Whether to load and deserialize workflow outputs. Set to `False` to improve performance when outputs are not needed.
- **executor_id**: Retrieve workflows with this executor ID (or one of these IDs).
- **is_fork**: If `True`, only retrieve workflows that were [forked](../tutorials/workflow-management.md#forking-workflows) from another workflow. If `False`, only retrieve workflows that are not forks.
- **has_parent**: If `True`, only retrieve workflows that have a parent workflow. If `False`, only retrieve workflows without a parent.
- **attributes**: Retrieve workflows whose [custom attributes](#setworkflowattributes) contain all the given key-value pairs (nested values are matched exactly). Only supported when using a Postgres system database; raises `DBOSException` on SQLite.
- **application_name**: Retrieve workflows owned by this application (or one of these applications). Workflows owned by no application are always included. If unset, retrieve only this application's workflows (or, if `workflow_ids` is set, workflows owned by any application).
- **shard_key**: Retrieve workflows under this [shard key](../tutorials/sharding.md) (or one of these shard keys).
- **parent_shard_key**: Retrieve workflows whose parent workflow is under this shard key (or one of these shard keys).
- **object_name**: Retrieve workflows that ran on a [durable object](../tutorials/durable-objects.md) of this type (or one of these types).
- **object_id**: Retrieve workflows that ran on a durable object with this object ID (or one of these IDs). Without `object_name`, matches objects of every type.

On a Postgres system database, this query is subject to the [`observability_query_timeout_sec`](./configuration.md#database-connection-settings) statement timeout (unless `workflow_ids` is set) and raises `DBOSQueryTimeoutError` if it exceeds it.

### list_queued_workflows_async

Coroutine version of [`list_queued_workflows`](#list_queued_workflows).

### list_workflow_steps
```python
def list_workflow_steps(
    workflow_id: str,
    *,
    load_output: bool = True,
    limit: Optional[int] = None,
    offset: Optional[int] = None,
    shard_key: Optional[str] = None,
) -> List[StepInfo]
```

Retrieve the steps of a workflow.
Steps are ordered by `function_id`. Use `limit` and `offset` to paginate results.
Set `load_output` to `False` to improve performance when step outputs and errors are not needed; the `output` and `error` fields are then always `None`.
On a Postgres system database, this query is subject to the [`observability_query_timeout_sec`](./configuration.md#database-connection-settings) statement timeout and raises `DBOSQueryTimeoutError` if it exceeds it.
This is a list of `StepInfo` objects, with the following structure:

```python
class StepInfo(TypedDict):
    # The unique ID of the step in the workflow. One-indexed.
    function_id: int
    # The name of the step
    function_name: str
    # The step's output, if any
    output: Optional[Any]
    # The error the step threw, if any
    error: Optional[Exception]
    # If the step starts or retrieves the result of a workflow, its ID
    child_workflow_id: Optional[str]
    # The Unix epoch timestamp at which this step started
    started_at_epoch_ms: Optional[int]
    # The Unix epoch timestamp at which this step completed
    completed_at_epoch_ms: Optional[int]
```

**Parameters:**
- `shard_key`: The workflow's [shard key](../tutorials/sharding.md).

### list_workflow_steps_async

Coroutine version of [`list_workflow_steps`](#list_workflow_steps).

### set_workflow_delay

```python
DBOS.set_workflow_delay(
    workflow_id: str,
    *,
    delay_seconds: Optional[float] = None,
    delay_until_epoch_ms: Optional[int] = None,
    shard_key: Optional[str] = None,
) -> None
```

Set or update the delay on a workflow.
Only affects workflows with `DELAYED` status.
Provide exactly one of `delay_seconds` (relative) or `delay_until_epoch_ms` (absolute).

**Parameters:**
- `workflow_id`: The ID of the workflow whose delay to set.
- `delay_seconds`: Delay the workflow by this many seconds from now. Must be non-negative.
- `delay_until_epoch_ms`: Delay the workflow until this absolute time, specified as a Unix epoch timestamp in milliseconds. Must be non-negative.
- `shard_key`: The workflow's [shard key](../tutorials/sharding.md).

### set_workflow_delay_async

Coroutine version of [`set_workflow_delay`](#set_workflow_delay).

### update_workflow_attributes

```python
DBOS.update_workflow_attributes(
    workflow_id: str,
    attributes: Optional[Dict[str, Any]],
    *,
    merge: bool = False,
    shard_key: Optional[str] = None,
) -> None
```

Replace the custom [attributes](#setworkflowattributes) attached to a workflow, identified by `workflow_id`.
By default, this overwrites the workflow's attributes dictionary. Pass `None` to clear all attributes.
Attributes must be a dictionary of JSON-serializable values.

You can use this to attach attributes to a workflow that started without them, or to update attributes as a workflow progresses.
This method is safe to call from within a workflow (including to update the calling workflow's own attributes).

**Parameters:**
- `workflow_id`: The ID of the workflow whose attributes to replace.
- `attributes`: The new attributes dictionary, or `None` to clear all attributes.
- `merge`: If `True`, atomically merge the top-level keys of `attributes` into the workflow's existing attributes instead of replacing them. Existing keys not in `attributes` are kept; keys in `attributes` overwrite existing values (nested dictionaries are replaced, not merged). Concurrent merges do not lose each other's keys. Raises `DBOSException` if `attributes` is `None`.
- `shard_key`: The workflow's [shard key](../tutorials/sharding.md).

### update_workflow_attributes_async

Coroutine version of [`update_workflow_attributes`](#update_workflow_attributes).

### cancel_workflow

```python
DBOS.cancel_workflow(
    workflow_id: str,
    *,
    cancel_children: bool = False,
    shard_key: Optional[str] = None,
) -> None
```

Cancel a workflow.
This sets its status to `CANCELLED` and preempts its execution (interrupting it at the beginning of its next step).

**Parameters:**
- **workflow_id**: The ID of the workflow to cancel.
- **cancel_children**: If `True`, also recursively cancels all child workflows started by this workflow.
- **shard_key**: The workflow's [shard key](../tutorials/sharding.md).

A workflow can't cancel itself.

### cancel_workflow_async

Coroutine version of [`cancel_workflow`](#cancel_workflow).

### cancel_workflows

```python
DBOS.cancel_workflows(
    workflow_ids: List[str],
    *,
    cancel_children: bool = False,
    shard_key: Optional[str] = None,
) -> None
```

Cancel multiple workflows. Behaves like [`cancel_workflow`](#cancel_workflow) but operates on a list of workflow IDs.

**Parameters:**
- `shard_key`: The workflows' [shard key](../tutorials/sharding.md).

### cancel_workflows_async

Coroutine version of [`cancel_workflows`](#cancel_workflows).

### resume_workflow

```python
DBOS.resume_workflow(
    workflow_id: str,
    *,
    queue_name: Optional[str] = None,
    queue_partition_key: Optional[str] = None,
    shard_key: Optional[str] = None,
) -> WorkflowHandle[Any]
```

Resume a workflow from its last completed step.
You can use this to resume workflows that are cancelled or have exceeded their maximum recovery attempts.
Raises `DBOSNonExistentWorkflowError` if the workflow does not exist.
A workflow can't resume itself.

**Parameters:**
- `queue_name`: Move the resumed workflow to this queue.
- `queue_partition_key`: Move the resumed workflow to this queue partition.
- `shard_key`: The workflow's [shard key](../tutorials/sharding.md).

### resume_workflow_async

Coroutine version of [`resume_workflow`](#resume_workflow).

### resume_workflows

```python
DBOS.resume_workflows(
    workflow_ids: List[str],
    *,
    queue_name: Optional[str] = None,
    queue_partition_key: Optional[str] = None,
    shard_key: Optional[str] = None,
) -> List[WorkflowHandle[Any]]
```

Resume multiple workflows. Behaves like [`resume_workflow`](#resume_workflow) but operates on a list of workflow IDs and returns a list of handles.
If any of the workflows does not exist, raises `DBOSNonExistentWorkflowError` without resuming any of them.

**Parameters:**
- `shard_key`: The workflows' [shard key](../tutorials/sharding.md).

### resume_workflows_async

Coroutine version of [`resume_workflows`](#resume_workflows). Returns `List[WorkflowHandleAsync[Any]]`.

### fork_workflow

```python
DBOS.fork_workflow(
    workflow_id: str,
    start_step: int,
    *,
    application_version: Optional[str] = None,
    queue_name: Optional[str] = None,
    queue_partition_key: Optional[str] = None,
    replacement_children: Optional[dict[str, str]] = None,
    timeout_seconds: Optional[float] = None,
    shard_key: Optional[str] = None,
) -> WorkflowHandle[Any]
```

Start a new execution of a workflow from a specific step.
The input step ID must match the `function_id` of the step returned by `list_workflow_steps`.
The specified `start_step` is the step from which the new workflow will start, so any steps whose ID is less than `start_step` will not be re-executed.
Raises `DBOSNonExistentWorkflowError` if the workflow identified by `workflow_id` does not exist.

The forked workflow will have a new workflow ID, which can be set with [`SetWorkflowID`](#setworkflowid).
It is possible to specify the application version on which the forked workflow will run by setting `application_version`, this is useful for "patching" workflows that failed due to a bug in a previous application version.

If `queue_name` or `queue_partition_key` is provided, the forked workflow is enqueued on that queue or partition instead of the original workflow's.

If `replacement_children` is provided, it maps original child workflow IDs to replacement child workflow IDs. When the forked workflow encounters a step that started a child workflow matching an original ID, it substitutes the replacement ID instead. This is useful when you need to fork a parent workflow that depends on the results of child workflows that have also been forked.

If `timeout_seconds` is provided, it sets a [timeout](#setworkflowtimeout) for the forked workflow, in seconds.

**Parameters:**
- `shard_key`: The workflow's [shard key](../tutorials/sharding.md).

### fork_workflow_async

Coroutine version of [`fork_workflow`](#fork_workflow).

### rewind_workflow

```python
DBOS.rewind_workflow(
    workflow_id: str,
    *,
    start_step: Optional[int] = None,
    application_version: Optional[str] = None,
    queue_name: Optional[str] = None,
    queue_partition_key: Optional[str] = None,
    shard_key: Optional[str] = None,
) -> WorkflowHandle[Any]
```

Rewind a workflow to a specific step and run it again from that step, keeping its workflow ID.
DBOS discards the workflow's recorded steps with IDs greater than or equal to `start_step`, then re-enqueues the workflow so it re-executes from that step.
Steps with an ID less than `start_step` are not re-executed; their recorded outputs are replayed.
The input step ID must match the `function_id` of the step returned by [`list_workflow_steps`](#list_workflow_steps).
If `start_step` is not provided, the workflow's entire history is discarded and it re-executes from the beginning.

Unlike [`fork_workflow`](#fork_workflow), which creates a new workflow with a new ID, rewind replays the workflow in place.
Other workflows and clients can keep sending messages to, reading events from, and reading streams from the same workflow ID, and its child workflows keep the same IDs.

Only a workflow in a terminal state (`SUCCESS`, `ERROR`, `CANCELLED`, or `MAX_RECOVERY_ATTEMPTS_EXCEEDED`) can be rewound.
To rewind a workflow that is still running, [cancel](#cancel_workflow) it first.

Rewinding a workflow:
- Clears its recorded output or error.
- Discards events it set at or after `start_step`, restoring each such event to the last value it set before `start_step` (or removing it if there is none).
- Deletes messages it consumed at or after `start_step`, as well as any unconsumed messages.
- Does not modify streamed values. Streams are append-only. New values will be appended to the end of existing streams. However, it does "un-close" any streams closed at or after `start_step`.
- Does not modify child workflows, even those started after `start_step`. If you want to rerun child workflows, delete them or rewind them separately.

**Parameters:**
- **workflow_id**: The ID of the workflow to rewind.
- **start_step**: The step to rewind to. Steps with IDs greater than or equal to this value are discarded and re-executed. Defaults to the first step.
- **application_version**: The [application version](../tutorials/upgrading-workflows.md) on which the rewound workflow runs. Useful for "patching" a workflow that failed due to a bug in a previous application version. Defaults to the workflow's current version.
- **queue_name**: Move the rewound workflow to this queue.
- **queue_partition_key**: Move the rewound workflow to this queue partition.
- **shard_key**: The workflow's [shard key](../tutorials/sharding.md).

### rewind_workflow_async

Coroutine version of [`rewind_workflow`](#rewind_workflow).

### recover_workflows

```python
DBOS.recover_workflows(
    executor_ids: List[str],
) -> List[WorkflowHandle[Any]]
```

Recover the `PENDING` workflows of the given executors, for example executors that crashed or were shut down.
Each recovered workflow is re-enqueued, then resumes from its last completed step on an executor running its application version.
Returns handles to the recovered workflows.
See [Workflow Recovery](../../production/workflow-recovery.md) for details.

Only recovers workflows belonging to this application.
Safe to call more than once: a workflow already picked up by a live executor is not recovered again.
May not be called from within a workflow or step.

**Parameters:**
- **executor_ids**: The IDs of the executors whose workflows to recover.

### recover_workflows_async

Coroutine version of [`recover_workflows`](#recover_workflows). Returns `List[WorkflowHandleAsync[Any]]`.

### delete_workflow

```python
DBOS.delete_workflow(
    workflow_id: str,
    *,
    delete_children: bool = False,
    shard_key: Optional[str] = None,
) -> None
```

Delete a workflow and all its associated data (inputs, outputs, step results, etc.) from the system database.

**Parameters:**
- **workflow_id**: The ID of the workflow to delete.
- **delete_children**: If `True`, also recursively deletes all child workflows started by this workflow.
- **shard_key**: The workflow's [shard key](../tutorials/sharding.md).

A workflow can't delete itself.

:::warning
This operation is irreversible. Once a workflow is deleted, it cannot be recovered, resumed, or forked.
:::

### delete_workflow_async

```python
DBOS.delete_workflow_async(
    workflow_id: str,
    *,
    delete_children: bool = False,
) -> Coroutine[Any, Any, None]
```

Coroutine version of [`delete_workflow`](#delete_workflow).

### delete_workflows

```python
DBOS.delete_workflows(
    workflow_ids: List[str],
    *,
    delete_children: bool = False,
    shard_key: Optional[str] = None,
) -> None
```

Delete multiple workflows and all their associated data. Behaves like [`delete_workflow`](#delete_workflow) but operates on a list of workflow IDs.

**Parameters:**
- `shard_key`: The workflows' [shard key](../tutorials/sharding.md).

### delete_workflows_async

Coroutine version of [`delete_workflows`](#delete_workflows).

### import_archived_workflow

```python
DBOS.import_archived_workflow(workflow_id: str, completed_at: int) -> WorkflowHandle[Any]
```

Copy a workflow from the [workflow archive](../tutorials/workflow-archiving.md) back into the system database and return a handle to it.
Requires [`workflow_archive`](./configuration.md#dbos-transact-enterprise-settings) and the DBOS Enterprise Extensions.
See the [workflow archiving reference](../tutorials/workflow-archiving.md#dbosimport_archived_workflow) for details.

**Parameters:**
- `workflow_id`: The workflow's ID. It must not already be in the system database.
- `completed_at`: The archived snapshot to import, as its `WorkflowStatus.completed_at` (epoch milliseconds).

### import_archived_workflow_async

Coroutine version of [`import_archived_workflow`](#import_archived_workflow).

## Workflow Schedules

### create_schedule

```python
DBOS.create_schedule(
    *,
    schedule_name: str,
    workflow_fn: Union[Callable[[datetime, Any], None], Callable[[datetime, Any], Coroutine[Any, Any, None]]],
    schedule: str,
    context: Any = None,
    automatic_backfill: bool = False,
    cron_timezone: Optional[str] = None,
    queue_name: Optional[str] = None,
    queue_partition_key: Optional[str] = None,
    shard_key: Optional[str] = None,
) -> None
```

Create a cron schedule that periodically invokes a workflow function.

**Parameters:**
- **schedule_name**: Unique name identifying this schedule.
- **workflow_fn**: The workflow function to invoke. Must take two arguments: a `datetime` (the scheduled execution time) and a context object. To schedule a [durable object](../tutorials/durable-objects.md#scheduling-and-debouncing) method, pass the method of a reference, such as `Agent.ref("user-42").on_tick`.
- **schedule**: A cron expression. Supports seconds as the first field with 6-field format.
- **context**: An optional context object passed to the workflow function on each invocation. Must be serializable.
- **automatic_backfill**: If `True`, on startup the scheduler will automatically backfill missed executions since the last time the schedule fired. Defaults to `False`.
- **cron_timezone**: [IANA timezone name](https://en.wikipedia.org/wiki/List_of_tz_database_time_zones) (e.g. `"America/New_York"`) in which to evaluate the cron expression. Defaults to `None` (UTC).
- **queue_name**: Optional name of a declared queue to enqueue scheduled workflows to. If `None`, uses an internal queue. This is useful for managing the concurrency of scheduled workflows. Defaults to `None`.
- **queue_partition_key**: The partition key under which to enqueue scheduled workflows, if `queue_name` is a [partitioned queue](../tutorials/queue-tutorial.md#partitioning-queues). Required on a partitioned queue, and requires `queue_name`.
- **shard_key**: The [shard key](../tutorials/sharding.md) of the schedule's workflows.

Schedules are owned by the application that creates them: only that application's processes fire the schedule, and its workflows run on that application.
Schedule names are globally unique across all applications sharing a system database, so creating a schedule whose name already exists (including one owned by a different application) raises an error.

DBOS uses [croniter](https://pypi.org/project/croniter/) to parse cron schedules and compute when they fire, so schedules follow croniter's syntax and semantics.
DBOS enables croniter's [`second_at_beginning`](https://pypi.org/project/croniter/#about-second-repeats) option, so seconds are an optional first field.
Valid cron schedules contain 5 or 6 items, separated by spaces:

```
 ┌────────────── second (optional)
 │ ┌──────────── minute
 │ │ ┌────────── hour
 │ │ │ ┌──────── day of month
 │ │ │ │ ┌────── month
 │ │ │ │ │ ┌──── day of week
 │ │ │ │ │ │
 │ │ │ │ │ │
 * * * * * *
```

**Example:**

```python
from datetime import datetime
from typing import Any
from dbos import DBOS

@DBOS.workflow()
def my_periodic_task(scheduled_time: datetime, context: Any):
    DBOS.logger.info(f"Running task scheduled for {scheduled_time} with context {context}")

# Create a schedule that runs every 5 minutes
DBOS.create_schedule(
    schedule_name="my-task-schedule", # The schedule name is a unique identifier of the schedule
    workflow_fn=my_periodic_task,
    schedule="*/5 * * * *",  # Every 5 minutes
    context="my context", # The context is passed into every iteration of the workflow
)
```

### create_schedule_async

Coroutine version of [`create_schedule`](#create_schedule).

### list_schedules

```python
DBOS.list_schedules(
    *,
    status: Optional[Union[str, List[str]]] = None,
    workflow_name: Optional[Union[str, List[str]]] = None,
    schedule_name_prefix: Optional[Union[str, List[str]]] = None,
    application_name: Optional[Union[str, List[str]]] = None,
) -> List[WorkflowSchedule]
```

Return all registered workflow schedules, optionally filtered. Returns a list of [`WorkflowSchedule`](#workflowschedule).

**Parameters:**
- **status**: Filter by status (e.g. `"ACTIVE"`) or a list of statuses.
- **workflow_name**: Filter by workflow name or a list of names.
- **schedule_name_prefix**: Filter by schedule name prefix or a list of prefixes.
- **application_name**: List only schedules owned by this application (or one of these applications). Schedules owned by no application are always included. If unset, list only this application's schedules.

### list_schedules_async

Coroutine version of [`list_schedules`](#list_schedules).

### get_schedule

```python
DBOS.get_schedule(name: str) -> Optional[WorkflowSchedule]
```

Return the [`WorkflowSchedule`](#workflowschedule) with the given name, or `None` if it does not exist.

### get_schedule_async

Coroutine version of [`get_schedule`](#get_schedule).

### delete_schedule

```python
DBOS.delete_schedule(name: str) -> None
```

Delete the schedule with the given name. No-op if it does not exist.

### delete_schedule_async

Coroutine version of [`delete_schedule`](#delete_schedule).

### pause_schedule

```python
DBOS.pause_schedule(name: str) -> None
```

Pause the schedule with the given name. A paused schedule does not fire.

### pause_schedule_async

Coroutine version of [`pause_schedule`](#pause_schedule).

### resume_schedule

```python
DBOS.resume_schedule(name: str) -> None
```

Resume a paused schedule so it begins firing again.

### resume_schedule_async

Coroutine version of [`resume_schedule`](#resume_schedule).

### apply_schedules

```python
DBOS.apply_schedules(
    schedules: List[ScheduleInput],
) -> None

class ScheduleInput(TypedDict):
    schedule_name: str
    workflow_fn: Union[Callable[[datetime, Any], None], Callable[[datetime, Any], Coroutine[Any, Any, None]]]
    schedule: str
    context: Any  # Optional, defaults to None
    automatic_backfill: bool  # Optional, defaults to False
    cron_timezone: Optional[str]  # Optional, defaults to None (UTC)
    queue_name: Optional[str]  # Optional, defaults to None (internal queue)
    queue_partition_key: Optional[str]  # Optional, required on a partitioned queue
```

Atomically apply a set of schedules.
Useful for declaratively defining all your static schedules in one place.
May not be called from within a workflow.

Existing schedules are upserted by name: all definition fields are replaced with the new entry's values (so any optional field left unset is cleared, e.g. an omitted `queue_name` reverts the schedule to the internal queue), while the schedule's ID, status, and last-fired time are preserved.

**Example:**

```python
DBOS.apply_schedules([
    {"schedule_name": "schedule-a", "workflow_fn": workflow_a, "schedule": "*/10 * * * *", "context": None},  # Every 10 minutes
    {"schedule_name": "schedule-b", "workflow_fn": workflow_b, "schedule": "0 0 * * *", "context": None},     # Every day at midnight
])
```

### apply_schedules_async

Coroutine version of [`apply_schedules`](#apply_schedules).

### backfill_schedule

```python
DBOS.backfill_schedule(
    schedule_name: str,
    start: datetime,
    end: datetime,
) -> List[WorkflowHandle[None]]
```

Enqueue (on the schedule's `queue_name`, or an internal queue if it has none) all executions of a schedule that would have run between `start` and `end` (both exclusive).
Each execution uses the same deterministic workflow ID as the live scheduler, so already-executed times are skipped.
May not be called from within a workflow.

### trigger_schedule

```python
DBOS.trigger_schedule(schedule_name: str) -> WorkflowHandle[None]
```

Immediately enqueue (on the schedule's `queue_name`, or an internal queue if it has none) the scheduled workflow at the current time.
May not be called from within a workflow.

### WorkflowSchedule

Some schedule management methods return the `WorkflowSchedule` type:

```python
class WorkflowSchedule(TypedDict):
    # The unique identifier of the schedule
    schedule_id: str
    # The human-readable name of the schedule
    schedule_name: str
    # The name of the workflow function to execute
    workflow_name: str
    # The class name of the workflow function, if it is a class method
    workflow_class_name: Optional[str]
    # The cron expression defining the schedule
    schedule: str
    # The status of the schedule: "ACTIVE" or "PAUSED"
    status: str
    # The context object passed to each workflow invocation
    context: Any
    # The timestamp of when the schedule last fired, if ever
    last_fired_at: Optional[str]
    # Whether missed executions are automatically backfilled on startup
    automatic_backfill: bool
    # The IANA timezone in which the cron expression is evaluated, or None for UTC
    cron_timezone: Optional[str]
    # The name of the queue scheduled workflows are enqueued to, or None for the internal queue
    queue_name: Optional[str]
    # The partition key scheduled workflows are enqueued under, if any
    queue_partition_key: Optional[str]
    # If the scheduled workflow is a durable object method, the object's type name and ID
    object_name: Optional[str]
    object_id: Optional[str]
    # The application that owns this schedule, or None if it is owned by no application
    application_name: Optional[str]
    # The shard key of the schedule's workflows
    shard_key: Optional[str]
```

### Workflow Status

Some workflow introspection and management methods return a `WorkflowStatus`.
This object has the following definition:

```python
class WorkflowStatus:
    # The workflow ID
    workflow_id: str
    # The workflow status. Must be one of ENQUEUED, DELAYED, SUSPENDED, PENDING, SUCCESS, ERROR, CANCELLED, or MAX_RECOVERY_ATTEMPTS_EXCEEDED
    status: str
    # The name of the workflow function
    name: str
    # The name of the workflow's class, if any
    class_name: Optional[str]
    # The name with which the workflow's class instance was configured, if any
    config_name: Optional[str]
    # If this workflow ran on a durable object, the object's type name and ID
    object_name: Optional[str]
    object_id: Optional[str]
    # The user who ran the workflow, if specified
    authenticated_user: Optional[str]
    # The role with which the workflow ran, if specified
    assumed_role: Optional[str]
    # All roles which the authenticated user could assume
    authenticated_roles: Optional[list[str]]
    # The deserialized workflow input object
    input: Optional[WorkflowInputs]
    # The workflow's output, if any
    output: Optional[Any]
    # The error the workflow threw, if any
    error: Optional[Exception]
    # Workflow start time, as a Unix epoch timestamp in ms
    created_at: Optional[int]
    # Last time the workflow status was updated, as a Unix epoch timestamp in ms
    updated_at: Optional[int]
    # If this workflow was enqueued, on which queue
    queue_name: Optional[str]
    # The executor to most recently execute this workflow
    executor_id: Optional[str]
    # The application version on which this workflow was started
    app_version: Optional[str]
    # The start-to-close timeout of the workflow in ms
    workflow_timeout_ms: Optional[int]
    # The deadline of a workflow, computed by adding its timeout to its start time.
    workflow_deadline_epoch_ms: Optional[int]
    # Unique ID for deduplication on a queue
    deduplication_id: Optional[str]
    # Priority of the workflow on the queue, starting from 1 ~ 2,147,483,647. Default 0 (highest priority).
    priority: Optional[int]
    # If this workflow is enqueued on a partitioned queue, its partition key
    queue_partition_key: Optional[str]
    # If this workflow was forked from another, that workflow's ID.
    forked_from: Optional[str]
    # Whether this workflow has ever been forked from by another workflow.
    was_forked_from: bool
    # If this workflow was started as a child of another workflow, that workflow's ID.
    parent_workflow_id: Optional[str]
    # The workflow's shard key
    shard_key: Optional[str]
    # The parent workflow's shard key
    parent_shard_key: Optional[str]
    # The Unix epoch timestamp in ms at which the workflow was last dequeued, if it had been enqueued
    dequeued_at: Optional[int]
    # The Unix epoch timestamp in ms before which the workflow should not be dequeued, if it was delayed
    delay_until_epoch_ms: Optional[int]
    # The Unix epoch timestamp in ms at which the workflow completed (SUCCESS, ERROR, or CANCELLED), if it has completed
    completed_at: Optional[int]
    # Custom key-value attributes attached to the workflow with SetWorkflowAttributes
    # or update_workflow_attributes, if any
    attributes: Optional[Dict[str, Any]]
    # If this workflow was enqueued by a scheduled workflow, that schedule's name
    schedule_name: Optional[str]
    # The application that owns this workflow, or None if it is owned by no application
    application_name: Optional[str]
```

## Context Variables

### logger

```python
DBOS.logger: Logger
```

Retrieve the DBOS logger. This is a pre-configured Python logger provided as a convenience.

### workflow_id

```python
DBOS.workflow_id: Optional[str]
```

Return the ID of the currently executing workflow. If a workflow is not executing, return None.

### shard_key

```python
DBOS.shard_key: Optional[str]
```

Return the [shard key](../tutorials/sharding.md) of the currently executing workflow, or None.

### step_id

```python
DBOS.step_id: Optional[int]
```

Return the step ID for the currently executing step. This is a unique identifier of the current step within the workflow. If a step is not currently executing, return None.

### step_status

```python
DBOS.step_status: Optional[StepStatus]
```

Return the status of the currently executing step.
If a step is not currently executing, return None.
The `StepStatus` object has the following properties:

```python
class StepStatus:
    # The unique ID of this step in its workflow.
    step_id: int
    # For steps with automatic retries, which attempt number (zero-indexed) is currently executing.
    current_attempt: Optional[int]
    # For steps with automatic retries, the maximum number of attempts that will be made before the step fails.
    max_attempts: Optional[int]
```

### span

```python
DBOS.span: Optional[opentelemetry.trace.Span]
```

Retrieve the OpenTelemetry span associated with the current workflow or step, or `None` if there is no active span.
You can use this to set custom attributes in your span.

### executor_id

```python
DBOS.executor_id: str
```

Retrieve the current executor ID, a unique process ID used to identify the application instance in distributed environments.

## Version Management

### application_version

```python
DBOS.application_version: str
```

Retrieve the application version of this process.

### list_application_versions

```python
DBOS.list_application_versions() -> List[VersionInfo]

class VersionInfo(TypedDict):
    # A unique ID for this version
    version_id: str
    # The unique name of this version
    version_name: str
    # The epoch timestamp (in milliseconds) of this version. This is used to determine the latest version.
    version_timestamp: int
    # The epoch timestamp (in milliseconds) when this version was first registered.
    created_at: int
    # The application that registered this version, or None if it is owned by no application
    application_name: Optional[str]
```

Return all registered application versions, ordered by timestamp descending (newest first).
Versions are tracked per application: this returns only versions registered by this application, plus versions owned by no application.
If called from within a workflow, the operation is recorded as a step.

### list_application_versions_async

```python
await DBOS.list_application_versions_async() -> List[VersionInfo]
```

Coroutine version of [`list_application_versions`](#list_application_versions).

### get_latest_application_version

```python
DBOS.get_latest_application_version() -> VersionInfo
```

Return the latest application version (the one with the highest timestamp) among versions registered by this application, plus versions owned by no application.
Raises `DBOSException` if no versions are registered.
If called from within a workflow, the operation is recorded as a step.

### get_latest_application_version_async

```python
await DBOS.get_latest_application_version_async() -> VersionInfo
```

Coroutine version of [`get_latest_application_version`](#get_latest_application_version).

### set_latest_application_version

```python
DBOS.set_latest_application_version(
    version_name: str,
    *,
    application_name: Optional[str] = None,
) -> None
```

Promote a version to latest by updating its timestamp to the current time.
This is useful when rolling back to a previous application version.
If called from within a workflow, the operation is recorded as a step.

**Parameters:**
- `version_name`: The name of the version to promote.
- `application_name`: The application to act as. Defaults to this application. Version names are globally unique across applications sharing a system database, so promoting a version registered by a different application raises an error.

### set_latest_application_version_async

```python
await DBOS.set_latest_application_version_async(
    version_name: str,
    *,
    application_name: Optional[str] = None,
) -> None
```

Coroutine version of [`set_latest_application_version`](#set_latest_application_version).

## Debouncing

You can create a `Debouncer` to debounce your workflows.
Debouncing delays workflow execution until some time has passed since the workflow has last been called.
This is useful for preventing wasted work when a workflow may be triggered multiple times in quick succession.
For example, if a user is editing an input field, you can debounce their changes to execute a processing workflow only after they haven't edited the field for some time:

### Debouncer.create

```python
Debouncer.create(
    workflow: Callable[P, R],
    *,
    debounce_timeout_sec: Optional[float] = None,
    queue: Optional[Union[Queue, str]] = None,
    application_name: Optional[str] = None,
) -> Debouncer[P, R]
```

**Parameters:**
- `workflow`: The workflow to debounce. Must be a function, a static method, or a method of a class, such as `Agent.on_message`. To debounce a method of a [configured instance](../tutorials/workflow-tutorial.md#workflows-in-classes) or a [durable object](../tutorials/durable-objects.md#scheduling-and-debouncing), pass the method of the class and pass the instance or durable object reference as the first argument of each call to [`debounce`](#debounce); each instance or object is debounced separately. Bound methods, such as `agent.on_message`, cannot be debounced and raise a `TypeError`.
- `debounce_timeout_sec`: After this time elapses since the first time a workflow is submitted from this debouncer, the workflow is started regardless of the debounce period.
- `queue`: When starting a workflow after debouncing, enqueue it on this queue (a `Queue` or a queue name) instead of an internal queue.
- `application_name`: Debounce on behalf of this application instead of your own: the debounced workflow is owned and run by that application.

### debounce

```python
debouncer.debounce(
    debounce_key: str,
    debounce_period_sec: float,
    *args: P.args,
    **kwargs: P.kwargs,
) -> WorkflowHandle[R]
```

Submit a workflow for execution but delay it by `debounce_period_sec`.
Returns a handle to the workflow.
The workflow may be debounced again, which further delays its execution (up to `debounce_timeout_sec`).
When the workflow eventually executes, it uses the **last** set of inputs passed into `debounce`.

Once the debounce period expires and the workflow is released for execution, the next call to `debounce` starts the debouncing process again for a new workflow execution.

**Parameters:**
- `debounce_key`: A key used to group workflow executions that will be debounced together. For example, if the debounce key is set to customer ID, each customer's workflows would be debounced separately.
- `debounce_period_sec`: Delay this workflow's execution by this period.
- `*args`: Variadic workflow arguments.
- `**kwargs`: Variadic workflow keyword arguments.

**Example Syntax**:

```python
@DBOS.workflow()
def process_input(user_input):
    ...

# Each time a user submits a new input, debounce the process_input workflow.
# The debouncer will wait until 60 seconds after the user stops submitting new inputs,
# then start the workflow processing the last input submitted.
debouncer = Debouncer.create(process_input)
def on_user_input_submit(user_id, user_input):
    debounce_key = user_id
    debounce_period_sec = 60
    debouncer.debounce(debounce_key, debounce_period_sec, user_input)
```

### Debouncer.create_async

```python
Debouncer.create_async(
    workflow: Callable[P, Coroutine[Any, Any, R]],
    *,
    debounce_timeout_sec: Optional[float] = None,
    queue: Optional[Union[Queue, str]] = None,
    application_name: Optional[str] = None,
) -> Debouncer[P, R]
```
Async version of `Debouncer.create`.

### debounce_async

```python
debouncer.debounce_async(
    debounce_key: str,
    debounce_period_sec: float,
    *args: P.args,
    **kwargs: P.kwargs,
) -> Coroutine[Any, Any, WorkflowHandleAsync[R]]
```

Async version of `debouncer.debounce`.

## Authentication

### authenticated_user

```python
DBOS.authenticated_user: Optional[str]
```

Return the current authenticated user, if any, associated with the current context.

### authenticated_roles

```python
DBOS.authenticated_roles: Optional[List[str]]
```

Return the roles granted to the current authenticated user, if any, associated with the current context.

### assumed_role

```python
DBOS.assumed_role: Optional[str]
```

Return the role currently assumed by the authenticated user, if any, associated with the current context.

### set_authentication

```python
DBOS.set_authentication(
  authenticated_user: Optional[str],
  authenticated_roles: Optional[List[str]]
) -> None
```

Set the current authenticated user and granted roles into the current context.  This would generally be done by HTTP middleware 

## Context Management

### SetWorkflowID

```python
SetWorkflowID(
    wfid: str,
    *,
    workflow_id_reuse_policy: Optional[WorkflowIDReusePolicy] = None,
)
```

Set the [workflow ID](../tutorials/workflow-tutorial.md#workflow-ids-and-idempotency) of the next workflow to run.
Should be used in a `with` statement.

**Parameters:**
- **wfid**: The workflow ID to assign.
- **workflow_id_reuse_policy**: What to do if a workflow with this ID already exists, whatever its status. Defaults to `"return-existing"`.
  - `"return-existing"`: return a handle to the existing workflow (or, for a direct call, its result) without starting a new one. This is the idempotency behavior described in [Workflow IDs and Idempotency](../tutorials/workflow-tutorial.md#workflow-ids-and-idempotency).
  - `"reject"`: raise `DBOSWorkflowIDInUseError` without starting a new workflow or modifying the existing one. The exception has `workflow_id`, `workflow_status`, and `workflow_name` attributes describing the existing workflow. Cannot be used with a [debouncer](#debouncing).

Example syntax:

```python
@DBOS.workflow()
def example_workflow():
    DBOS.logger.info(f"I am a workflow with ID {DBOS.workflow_id}")

# The workflow will run with the supplied ID
with SetWorkflowID("very-unique-id"):
    example_workflow()
```

Example of rejecting a reused workflow ID:

```python
from dbos import DBOS, SetWorkflowID
from dbos import error as dboserror

def submit_order(order_id: str, order: Order) -> str:
    try:
        with SetWorkflowID(f"order-{order_id}", workflow_id_reuse_policy="reject"):
            handle = DBOS.start_workflow(process_order, order)
        return handle.get_result()
    except dboserror.DBOSWorkflowIDInUseError:
        return "already started"
```

### SetShardKey

```python
SetShardKey(
    shard_key: str,
)
```

Set the [shard key](../tutorials/sharding.md) of every workflow started, enqueued, or called in the block.
Should be used in a `with` statement.

Example syntax:

```python
with SetShardKey("orders"):
    handle = queue.enqueue(process_order, order)
```

### SetWorkflowTimeout

```python
SetWorkflowTimeout(
    workflow_timeout_sec: Optional[float]
)
```

Set a timeout for all enclosed workflow invocations or enqueues.
When the timeout expires, the workflow **and all its children** are cancelled.
Cancelling a workflow sets its status to `CANCELLED` and preempts its execution at the beginning of its next step.

Timeouts are **start-to-completion**: if a workflow is enqueued, the timeout does not begin until the workflow is dequeued and starts execution.
Also, timeouts are **durable**: they are stored in the database and persist across restarts, so workflows can have very long timeouts.

Timeout deadlines are propagated to child workflows by default, so when a workflow's deadline expires all of its child workflows (and their children, and so on) are also cancelled.
If you want to detach a child workflow from its parent's timeout, you can start it with `SetWorkflowTimeout(custom_timeout)` to override the propagated timeout.
You can use `SetWorkflowTimeout(None)` to start a child workflow with no timeout.

Example syntax:

```python
@DBOS.workflow()
def example_workflow():
    ...

# If the workflow does not complete within 10 seconds, it times out and is cancelled
with SetWorkflowTimeout(10):
    example_workflow()
```

### SetWorkflowAttributes

```python
SetWorkflowAttributes(
    attributes: Optional[Dict[str, Any]]
)
```

Attach a dictionary of custom key-value attributes to all workflows started or enqueued within the block.
Attributes must be a dictionary of JSON-serializable values.
Pass `None` to attach no attributes.

Attributes are recorded in a workflow's [status](#workflow-status) at creation time and are **not inherited** by child workflows.
You can later retrieve a workflow's attributes from its [`WorkflowStatus`](#workflow-status) and filter workflows by attribute with [`list_workflows`](#list_workflows) and [`list_queued_workflows`](#list_queued_workflows).
To change a workflow's attributes after it is created, use [`update_workflow_attributes`](#update_workflow_attributes).

Attributes are stored in Postgres as GIN-indexed JSONB, so they are efficiently searchable.

Example syntax:

```python
@DBOS.workflow()
def example_workflow():
    ...

# example_workflow is recorded with these attributes
with SetWorkflowAttributes({"customer": "acme", "region": "us-east-1"}):
    example_workflow()
```

### PropagateOtelContext

```python
PropagateOtelContext(
    context: Optional[opentelemetry.context.Context] = None
)
```

Propagate the current OpenTelemetry context (or optionally, a passed-in context) to all workflows started or enqueued within the block, so their spans join the caller's trace.
See [the tracing tutorial](../tutorials/logging-and-tracing.md#keeping-enqueued-workflows-on-the-callers-trace) for an overview.

The propagated trace context is durably recorded in the workflow's [attributes](#setworkflowattributes) (under the reserved `dbos.otelContext` key), so the workflow's span parents to the caller's trace no matter when or where the workflow runs: immediately, after a queue handoff (possibly in another process), or on recovery.
Only the W3C trace context (`traceparent`/`tracestate`) is propagated, not baggage.
If there is no active span, nothing is recorded.

The propagated context is **not inherited** by child workflows; use `PropagateOtelContext` again inside a workflow to keep its children on the same trace.

Requires the DBOS OpenTelemetry dependencies (`pip install dbos[otel]`); [tracing](../tutorials/logging-and-tracing.md#tracing) must be enabled for the propagated context to take effect.
To propagate a trace context when enqueuing from outside a DBOS application, use the `otel_context` field of DBOS Client's [`EnqueueOptions`](./client.md#enqueue) instead.

Example syntax:

```python
with PropagateOtelContext():
    handle = DBOS.enqueue_workflow("example_queue", workflow_function, ...)
```

### DBOSContextEnsure

```python
DBOSContextEnsure()

  # Code inside will run with a DBOS context available
  with DBOSContextEnsure():
    # Call DBOS functions
    pass
```

Use of `DBOSContextEnsure` ensures that there is a DBOS context associated with the enclosed code prior to calling DBOS functions.  `DBOSContextEnsure` is generally not used by applications directly, but used by event dispatchers, HTTP server middleware, etc., to set up the DBOS context prior to entry into function calls.

### DBOSContextSetAuth

```python
DBOSContextSetAuth(user: Optional[str], roles: Optional[List[str]])

  # Code inside will run with `curuser` and `curroles`
  with DBOSContextSetAuth(curuser, curroles):
    # Call DBOS functions
    pass
```

`with DBOSContextSetAuth` sets the current authorized user and roles for the code inside the `with` block.  Similar to `DBOSContextEnsure`, `DBOSContextSetAuth` also ensures that there is a DBOS context associated with the enclosed code prior to calling DBOS functions.

`DBOSContextSetAuth` is generally not used by applications directly, but used by event dispatchers, HTTP server middleware, etc., to set up the DBOS context prior to entry into function calls.

## Alerting

### alert_handler

```python
@DBOS.alert_handler
def my_handler(rule_type: str, message: str, metadata: Dict[str, str]) -> None:
    ...
```

Register a function to handle [alerts](../../conductor/alerting.md) received from Conductor.
The handler function is called with three arguments:

- **rule_type**: The type of alert rule. One of `WorkflowFailure`, `SlowQueue`, or `UnresponsiveApplication`.
- **message**: The alert message.
- **metadata**: A dictionary of string key-value pairs with additional alert information.

Only one alert handler may be registered per application, and it must be defined after DBOS is initialized (`DBOS(config=...)`) and before `DBOS.launch()` is called.
If no handler is registered, alerts are logged to the DBOS logger.

**Example syntax:**

```python
@DBOS.alert_handler
def handle_alert(rule_type: str, message: str, metadata: dict[str, str]) -> None:
    DBOS.logger.warning(f"Alert received: {rule_type} - {message}")
    for key, value in metadata.items():
        DBOS.logger.warning(f"  {key}: {value}")
```

## Custom Serialization

DBOS must serialize data such as workflow inputs and outputs and step outputs to store it in the system database.
By default, data is serialized with `pickle` then Base64-encoded, but you can optionally supply a custom serializer through DBOS configuration.
A custom serializer must match this interface:

```python
class Serializer(ABC):

    @abstractmethod
    def serialize(self, data: Any) -> str:
        pass

    @abstractmethod
    def deserialize(self, serialized_data: str) -> Any:
        pass

    def name(self) -> str:
        """The serializer's `name` is stored with serialized values and used to ensure that the correct deserializer is used."""
        return "custom_serializer"
```

For example, here is how to configure DBOS to use a JSON serializer:

```python
import json
import os
from typing import Any

from dbos import DBOS, DBOSConfig, Serializer

class JsonSerializer(Serializer):
    def serialize(self, data: Any) -> str:
        return json.dumps(data)

    def deserialize(self, serialized_data: str) -> Any:
        return json.loads(serialized_data)

    def name(self) -> str:
        return "basic_json"

serializer = JsonSerializer()
config: DBOSConfig = {
    "name": "dbos-starter",
    "application_version": "0.1.0",
    "system_database_url": os.environ.get("DBOS_SYSTEM_DATABASE_URL"),
    "serializer": serializer
}
DBOS(config=config)
DBOS.launch()
```

## Serialization Strategy

Several DBOS methods accept an optional `serialization_type` parameter that controls how data is serialized.
This is useful for cross-language interoperability&mdash;for example, if a TypeScript or Java DBOS application needs to read events or messages set by a Python application.

```python
from dbos import WorkflowSerializationFormat
```

The available strategies are:

- **`WorkflowSerializationFormat.DEFAULT`**: Uses the serializer configured in [`DBOSConfig`](./configuration.md) (defaults to pickle). When called from within a workflow, uses that workflow's serialization format instead (for example, the portable format for a workflow that uses portable serialization).
- **`WorkflowSerializationFormat.PORTABLE`**: Uses a portable JSON format (`portable_json`) that can be deserialized by DBOS applications in any language.
- **`WorkflowSerializationFormat.NATIVE`**: Explicitly uses the native Python pickle serializer (`py_pickle`).