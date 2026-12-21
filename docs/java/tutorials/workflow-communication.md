---
sidebar_position: 40
title: Communicating with Workflows
title_meta: Java Workflow Messages, Events & Streams
description: Send messages to running Java workflows, publish their progress, and stream their output to clients with DBOS messages, events, and streams.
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

#### send

```java
void send(String destinationId, Object message, String topic, String idempotencyKey)
```

You can call `dbos.send()` to send a message to a workflow.
Messages can optionally be associated with a topic and are queued on the receiver per topic.

You can also call [`send`](../reference/client.md#send) from outside of your DBOS application with the [DBOS Client](../reference/client.md) 
or with the ['dbos.send_message' PL/pgSQL function](../../explanations/system-tables.md#dbossend_message)

#### recv

```java
<T> Optional<T> recv(String topic, Duration timeout)
<T> Optional<T> recv(String topic, Duration timeout, boolean suspend)
```

Workflows can call `dbos.recv()` to receive messages sent to them, optionally for a particular topic.
Each call to `recv()` waits for and consumes the next message to arrive in the queue for the specified topic, returning `Optional.empty()` if the wait times out.
If the topic is not specified, this method only receives messages sent without a topic.

If a workflow may wait a long time for a message, you can [suspend it](./workflow-tutorial.md#suspending-workflows) while it waits by passing `true` as `suspend`, so it consumes no resources while waiting:

```java
@Workflow
public String approvalWorkflow() {
    // Ask a reviewer for approval, then suspend for up to a week while waiting for a decision
    return dbos.<String>recv("approval", Duration.ofDays(7), true).orElse("no decision");
}
```

If a message is already waiting, `recv` returns it immediately.
Otherwise, the workflow suspends until a message is sent on its topic or the timeout passes.
Any `send` on that topic wakes it, including one from a [`DBOSClient`](../reference/client.md) or a process without suspend mode; a process of the workflow's application with suspend mode on then wakes it.

#### sendBulk

```java
void sendBulk(List<SendMessage> messages)
```

You can call `dbos.sendBulk()` to send multiple messages to workflows in a single batch.
Each `SendMessage` in the list specifies its own destination, message, topic, and optional idempotency key — messages need not share the same destination workflow.

```java
dbos.sendBulk(List.of(
    new SendMessage(orderWorkflowId, "confirmed", ORDER_STATUS),
    new SendMessage(inventoryWorkflowId, order, RESERVE_TOPIC),
    new SendMessage(notificationWorkflowId, customerId, NOTIFY_TOPIC)));
```

You can also call [`sendBulk`](../reference/client.md#sendbulk) from outside your DBOS application with the [DBOS Client](../reference/client.md).

#### Messages Example

Messages are especially useful for sending notifications to a workflow.
For example, in a payments system, after redirecting customers to a payments page, the checkout workflow must wait for a notification that the user has paid.

To wait for this notification, the payments workflow uses `recv()`, executing failure-handling code if the notification doesn't arrive in time:

```java
interface Checkout {
    void checkoutWorkflow();
}

class CheckoutImpl implements Checkout {
    private static final String PAYMENT_STATUS = "payment_status";

    @Workflow
    public void checkoutWorkflow() {
        // Validate the order, redirect the customer to a payments page,
        // then wait for a notification.
        Optional<String> paymentStatus = dbos.<String>recv(PAYMENT_STATUS, Duration.ofSeconds(60));
        if (paymentStatus.isPresent() && paymentStatus.get().equals("paid")) {
            // Handle a successful payment.
        } else {
            // Handle a failed payment or timeout.
        }
    }
}
```

An endpoint waits for the payment processor to send the notification, then uses `send()` to forward it to the workflow:

```java
app.post("/payment_webhook/{workflow_id}/{payment_status}", ctx -> {
    String workflowId = ctx.pathParam("workflow_id");
    String paymentStatus = ctx.pathParam("payment_status");
    // Send the payment status to the checkout workflow.
    dbos.send(workflowId, paymentStatus, PAYMENT_STATUS, null);
    ctx.result("Payment status sent");
});
```

#### Reliability Guarantees

All messages are persisted to the database, so if `send` completes successfully, the destination workflow is guaranteed to be able to `recv` it.
If you're sending a message from a workflow, DBOS guarantees exactly-once delivery.
If you're sending a message from normal Java code, you can use a unique idempotency key to guarantee exactly-once delivery.

## Workflow Events

Workflows can publish _events_, which are key-value pairs associated with the workflow.
They are useful for publishing information about the status of a workflow or to send a result to clients while the workflow is running.

<img src={require('@site/static/img/workflow-communication/workflow-events.png').default} alt="DBOS Steps" width="750" className="custom-img"/>

#### setEvent

```java
void setEvent(String key, Object value, SerializationStrategy serialization)
```

Any workflow can call [`dbos.setEvent`](../reference/methods.md#setevent) to publish a key-value pair, or update its value if it has already been published.

#### getEvent

```java
<T> Optional<T> getEvent(String workflowId, String key, Duration timeout)
```

You can call [`dbos.getEvent`](../reference/methods.md#getevent) to retrieve the value published by a particular workflow identity for a particular key.
If the event does not yet exist, this call waits for it to be published, returning `Optional.empty()` if the wait times out.

You can also call [`getEvent`](../reference/client.md#getevent) from outside of your DBOS application with [DBOS Client](../reference/client.md).

#### getAllEvents

```java
Map<String, Object> getAllEvents(String workflowId)
```

You can call [`dbos.getAllEvents`](../reference/methods.md#getallevents) to retrieve the latest values of all events published by a workflow, as a map from event key to value.
Unlike `getEvent`, it doesn't wait: it returns whatever events the workflow has published so far.

#### Events Example

Events are especially useful for writing interactive workflows that communicate information to their caller.
For example, in a checkout system, after validating an order, the checkout workflow needs to send the customer a unique payment ID.
To communicate the payment ID to the customer, it uses events.

The payments workflow emits the payment ID using `setEvent()`:

```java
interface Checkout {
    void checkoutWorkflow();
}

class CheckoutImpl implements Checkout {
    private static final String PAYMENT_ID = "payment_id";

    @Workflow
    public void checkoutWorkflow() {
        // ... validation logic
        String paymentId = generatePaymentId();
        dbos.setEvent(PAYMENT_ID, paymentId);
        // ... continue processing
    }
}
```

The handler that originally started the workflow uses `getEvent()` to await this payment ID, then returns it:

```java
app.post("/checkout/{idempotency_key}", ctx -> {
    String idempotencyKey = ctx.pathParam("idempotency_key");

    // Idempotently start the checkout workflow in the background.
    WorkflowHandle<Void, RuntimeException> handle = dbos.startWorkflow(
        () -> checkoutProxy.checkoutWorkflow(),
        new StartWorkflowOptions().withWorkflowId(idempotencyKey)
    );

    // Wait for the checkout workflow to send a payment ID, then return it.
    Optional<String> paymentId = dbos.<String>getEvent(handle.workflowId(), PAYMENT_ID, Duration.ofSeconds(60));
    if (paymentId.isEmpty()) {
        ctx.status(404);
        ctx.result("Checkout failed to start");
    } else {
        ctx.result(paymentId.get());
    }
});
```

#### Reliability Guarantees

All events are persisted to the database, so the latest version of an event is always retrievable.
Additionally, if `getEvent` is called in a workflow, the retrieved value is persisted in the database so workflow recovery can use that value, even if the event is later updated.

## Workflow Streaming

Workflows can stream data in real time to clients.
This is useful for streaming results from a long-running workflow or LLM call or for monitoring or progress reporting.

<img src={require('@site/static/img/workflow-communication/workflow-streams.png').default} alt="DBOS Steps" width="750" className="custom-img"/>

#### Writing to Streams

```java
void writeStream(String key, Object value)
```

You can write values to a stream from a workflow or its steps using [`dbos.writeStream`](../reference/methods.md#writestream).
A workflow may have any number of streams, each identified by a unique key.

When you are done writing to a stream, you should close it with [`dbos.closeStream`](../reference/methods.md#closestream), which must be called from a workflow, not a step.
Otherwise, readers stop when the workflow terminates.

```java
void closeStream(String key)
```

DBOS streams are immutable and append-only.
Writes to a stream from a workflow happen exactly-once.
Writes to a stream from a step happen at-least-once; if a step fails and is retried, it may write to the stream multiple times.
Readers will see all values written to the stream from all tries of the step in the order in which they were written.

**Example syntax:**

```java
@Workflow
public void producerWorkflow() {
    dbos.writeStream(EXAMPLE_KEY, "value1");
    dbos.writeStream(EXAMPLE_KEY, "value2");
    dbos.closeStream(EXAMPLE_KEY); // Signal completion
}
```

#### Reading from Streams

```java
Iterator<Object> readStream(String workflowId, String key)
```

You can read values from a stream using [`dbos.readStream`](../reference/methods.md#readstream).
It returns a blocking iterator that yields each value in the stream identified by a workflow ID and key, in order, until the stream is closed or the workflow terminates.

You can also read from a stream from outside a DBOS application with a [DBOS Client](../reference/client.md#readstream).

**Example syntax:**

```java
Iterator<Object> values = dbos.readStream(workflowId, EXAMPLE_KEY);
while (values.hasNext()) {
    System.out.println("Received: " + values.next());
}
```
