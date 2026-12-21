---
sidebar_position: 50
title: Communicating with Workflows
title_meta: TypeScript Workflow Messages, Events & Streams
description: Send messages to running TypeScript workflows, publish their progress, and stream their output to clients with DBOS messages, events, and streams.
---

DBOS provides a few different ways to communicate with your workflows.
You can:

- [Send messages to workflows](#workflow-messaging-and-notifications)
- [Publish events from workflows for clients to read](#workflow-events)
- [Stream values from workflows to clients](#workflow-streaming)


## Workflow Messaging and Notifications
You can send messages to a specific workflow.
This is useful for signaling a workflow or sending notifications to it while it's running.

<img src={require('@site/static/img/workflow-communication/workflow-messages.png').default} alt="DBOS Steps" width="750" className="custom-img"/>

#### Send

```typescript
DBOS.send<T>(destinationID: string, message: T, topic?: string, idempotencyKey?: string): Promise<void>;
```

You can call `DBOS.send()` to send a message to a workflow.
Messages can optionally be associated with a topic and are queued on the receiver per topic.

You can also call [`send`](../reference/client.md#send) from outside of your DBOS application with the [DBOS Client](../reference/client.md)
or with the [`dbos.send_message` PL/pgSQL function](../../explanations/system-tables.md#dbossend_message)

#### Recv

```typescript
DBOS.recv<T>(topic?: string, options?: RecvOptions): Promise<T | null>
```

Workflows can call `DBOS.recv()` to receive messages sent to them, optionally for a particular topic.
Each call to `recv()` waits for and consumes the next message to arrive in the queue for the specified topic, returning `null` if the wait times out.  The default timeout is 60 seconds.  A timeout is recommended even for operations that "should eventually complete"; the timeout should exceed the longest normal execution time and serve as a safeguard to detect and report unexpected behavior rather than waiting forever.
If the topic is not specified, this method only receives messages sent without a topic.

If a workflow may wait a long time for a message, you can [suspend it](./workflow-tutorial.md#suspending-workflows) while it waits by passing `suspend: true` so it consumes no resources while waiting:

```typescript
async function approvalWorkflowFunction() {
  // ... Ask a reviewer for approval.
  // Suspend for up to a week while waiting for a decision
  const decision = await DBOS.recv<string>("approval", { timeoutSeconds: 7 * 24 * 60 * 60, suspend: true });
}
```

If a message is already waiting, `recv` returns it immediately.
Otherwise, the workflow suspends until a message is sent on its topic or the timeout passes.
Any `send` on that topic wakes it, including one from a [`DBOSClient`](../reference/client.md) or a process without suspend mode.

#### Messages Example

Messages are especially useful for sending notifications to a workflow.
For example, in the [e-commerce demo](../examples/checkout-tutorial.md), the checkout workflow, after redirecting customers to a secure payments service, must wait for a notification from that service that the payment has finished processing.

To wait for this notification, the payments workflow uses `recv()`, executing failure-handling code if the notification doesn't arrive in time:

```javascript
@DBOS.workflow()
static async checkoutWorkflow(...): Promise<void> {
  ...
  const notification = await DBOS.recv<string>(PAYMENT_STATUS, timeout);
  if (notification) {
      ... // Handle the notification.
  } else {
      ... // Handle a timeout.
  }
}
```

A webhook waits for the payment processor to send the notification, then uses `send()` to forward it to the workflow:

```javascript
static async paymentWebhook(): Promise<void> {
  const notificationMessage = ... // Parse the notification.
  const workflowID = ... // Retrieve the workflow ID from notification metadata.
  await DBOS.send(workflowID, notificationMessage, PAYMENT_STATUS);
}
```

#### Reliability Guarantees

All messages are persisted to the database, so if `send` completes successfully, the destination workflow is guaranteed to be able to `recv` it.
If you're sending a message from a workflow, DBOS guarantees exactly-once delivery.
If you're sending a message from normal TypeScript code, you can specify an idempotency key for `send` to guarantee exactly-once delivery.

## Workflow Events

Workflows can publish _events_, which are key-value pairs associated with the workflow.
They are useful for publishing information about the status of a workflow or to send a result to clients while the workflow is running.

<img src={require('@site/static/img/workflow-communication/workflow-events.png').default} alt="DBOS Steps" width="750" className="custom-img"/>

#### setEvent

```typescript
DBOS.setEvent<T>(key: string, value: T): Promise<void>
```

Any workflow can call [`DBOS.setEvent`](../reference/methods.md#dbossetevent) to publish a key-value pair, or update its value if it has already been published.

#### getEvent

```typescript
DBOS.getEvent<T>(workflowID: string, key: string, timeoutSeconds?: number): Promise<T | null>
```

You can call [`DBOS.getEvent`](../reference/methods.md#dbosgetevent) to retrieve the value published by a particular workflow ID for a particular key.
If the event does not yet exist, this call waits for it to be published, returning `null` if the wait times out.  The default timeout is 60 seconds.  A timeout is recommended even for operations that "should eventually complete"; the timeout should exceed the longest normal execution time and serve as a safeguard to detect and report unexpected behavior rather than waiting forever.

You can also call [`getEvent`](../reference/client.md#getevent) from outside of your DBOS application with [DBOS Client](../reference/client.md).

#### Events Example

Events are especially useful for writing interactive workflows that communicate information to their caller.
For example, in the [e-commerce demo](../examples/checkout-tutorial.md), the checkout workflow, after validating an order, directs the customer to a secure payments service to handle credit card processing.
To communicate the payments URL to the customer, it uses events.

The checkout workflow emits the payments URL using `setEvent()`:

```javascript
@DBOS.workflow()
static async checkoutWorkflow(...): Promise<void> {
  ...
  const paymentsURL = ...
  await DBOS.setEvent(PAYMENT_URL, paymentsURL);
  ... 
}
```

The HTTP handler that originally started the workflow uses `getEvent()` to await this URL, then redirects the customer to it:

```javascript
static async webCheckout(...): Promise<void> {
  const handle = await DBOS.startWorkflow(Shop).checkoutWorkflow(...);
  const url = await DBOS.getEvent<string>(handle.workflowID, PAYMENT_URL, 300);
  if (url === null) {
    ... // Redirect the customer to a cancellation page.
  } else {
    ... // Redirect the customer to the payments URL.
  }
}
```

#### Reliability Guarantees

All events are persisted to the database, so the latest version of an event is always retrievable.
Additionally, if `getEvent` is called in a workflow, the retrieved value is persisted in the database so workflow recovery can use that value, even if the event is later updated.

## Workflow Streaming

Workflows can stream data in real time to clients.
This is useful for streaming results from a long-running workflow or LLM call or for monitoring or progress reporting.

<img src={require('@site/static/img/workflow-communication/workflow-streams.png').default} alt="DBOS Steps" width="750" className="custom-img"/>

#### Writing to Streams

```typescript
DBOS.writeStream<T>(key: string, value: T): Promise<void>
```

You can write values to a stream from a workflow or its steps using [`DBOS.writeStream`](../reference/methods.md#dboswritestream).
A workflow may have any number of streams, each identified by a unique key.

When you are done writing to a stream, you should close it with [`DBOS.closeStream`](../reference/methods.md#dbosclosestream), which you can call from a workflow or its steps.
Otherwise, streams are automatically closed when the workflow terminates.

```typescript
DBOS.closeStream(key: string): Promise<void>
```

DBOS streams are immutable and append-only.
Writes to a stream from a workflow happen exactly-once.
Writes to a stream from a step happen at-least-once; if a step fails and is retried, it may write to the stream multiple times.
Readers will see all values written to the stream from all tries of the step in the order in which they were written.

**Example syntax:**

```typescript
async function producerWorkflowFunction() {
  await DBOS.writeStream("example_key", { step: 1, data: "value1" });
  await DBOS.writeStream("example_key", { step: 2, data: "value2" });
  await DBOS.closeStream("example_key"); // Signal completion
}

const producerWorkflow = DBOS.registerWorkflow(producerWorkflowFunction);
```

#### Reading from Streams

```typescript
DBOS.readStream<T>(
  workflowID: string,
  key: string,
  options?: ReadStreamOptions
): AsyncGenerator<T, void, unknown>
```

You can read values from a stream from anywhere using [`DBOS.readStream`](../reference/methods.md#dbosreadstream).
This function reads values from a stream identified by a workflow ID and key, yielding each value in order until the stream is closed or the workflow terminates.

You can also read from a stream from outside a DBOS application with a [DBOS Client](../reference/client.md#readstream).

**Example syntax:**

```typescript
for await (const value of DBOS.readStream(workflowID, "example_key")) {
  console.log(`Received: ${JSON.stringify(value)}`);
}
```

#### Stream Timeouts

By default, a read waits indefinitely for the next value.
Pass `timeoutSeconds` to bound that wait; if no value arrives in time, the read throws `DBOSStreamTimeoutError`.

The timeout applies to **each value**, not to the read as a whole: the clock restarts every time a value is delivered.
A `readStream` loop with `timeoutSeconds: 30` therefore times out when the producer goes quiet for 30 seconds, however long the stream itself runs.

```typescript
import { DBOS, Error as DBOSErrors } from "@dbos-inc/dbos-sdk";

try {
  for await (const value of DBOS.readStream(workflowID, "example_key", { timeoutSeconds: 30 })) {
    console.log(`Received: ${JSON.stringify(value)}`);
  }
} catch (e) {
  if (DBOSErrors.isStreamTimeoutError(e)) {
    console.log("The producer stopped sending values");
  } else {
    throw e;
  }
}
```

:::note
Match a stream timeout with `isStreamTimeoutError` rather than `instanceof DBOSStreamTimeoutError`, as in the example above.
:::