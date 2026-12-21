---
sidebar_position: 30
title: Migrating From Temporal
description: Migrate a Temporal application to DBOS, with a mapping from activities, signals, queries, task queues, and timers to their DBOS equivalents.
hide_table_of_contents: false
---

This guide explains how to migrate a Temporal application to DBOS, with a focus on how each major Temporal feature translates to DBOS.

:::info
For a high-level comparison of DBOS and Temporal's architectures, see [Comparing DBOS and Temporal](./comparing-temporal.md).
:::

## Workflows

The core feature of both DBOS and Temporal is durably executed workflows.
Both DBOS and Temporal automatically recover workflows from the last completed step (activity) after any failure.
Both DBOS and Temporal support extremely long-running workflows, including workflows that run for weeks or months.

**Temporal:**
```python
@workflow.defn
class OrderWorkflow:
    @workflow.run
    async def run(self, order: Order) -> str:
        result = await workflow.execute_activity(
            validate_order,
            order,
            start_to_close_timeout=timedelta(seconds=30),
        )
        confirmation = await workflow.execute_activity(
            process_payment,
            result,
            start_to_close_timeout=timedelta(seconds=60),
        )
        return confirmation
```

**DBOS:**

<Tabs groupId="language" queryString="language">
<TabItem value="python" label="Python">

```python
@DBOS.workflow()
def order_workflow(order: Order) -> str:
    result = validate_order(order)
    confirmation = process_payment(result)
    return confirmation
```

Learn more in the [workflows tutorial](../python/tutorials/workflow-tutorial.md).

</TabItem>
<TabItem value="typescript" label="TypeScript">

```typescript
async function orderWorkflow(order: Order): Promise<string> {
    const result = await validateOrder(order);
    const confirmation = await processPayment(result);
    return confirmation;
}
const orderWorkflowFn = DBOS.registerWorkflow(orderWorkflow);
```

Learn more in the [workflows tutorial](../typescript/tutorials/workflow-tutorial.md).

</TabItem>
<TabItem value="go" label="Go">

```go
func OrderWorkflow(ctx dbos.DBOSContext, order Order) (string, error) {
    result, err := dbos.RunAsStep(ctx, func(stepCtx context.Context) (string, error) {
        return validateOrder(stepCtx, order)
    }, dbos.WithStepName("validateOrder"))
    if err != nil {
        return "", err
    }
    confirmation, err := dbos.RunAsStep(ctx, func(stepCtx context.Context) (string, error) {
        return processPayment(stepCtx, result)
    }, dbos.WithStepName("processPayment"))
    return confirmation, err
}
```

Learn more in the [workflows tutorial](../golang/tutorials/workflow-tutorial.md).

</TabItem>
<TabItem value="java" label="Java">

```java
@Workflow(name = "orderWorkflow")
public String orderWorkflow(Order order) {
    String result = dbos.runStep(() -> validateOrder(order), "validateOrder");
    String confirmation = dbos.runStep(() -> processPayment(result), "processPayment");
    return confirmation;
}
```

Learn more in the [workflows tutorial](../java/tutorials/workflow-tutorial.md).

</TabItem>
<TabItem value="rust" label="Rust">

```rust
async fn order_workflow(order: Order) -> dbos::Result<String> {
    let result = step("validate_order", || validate_order(&order)).await?;
    let confirmation = step("process_payment", || process_payment(&result)).await?;
    Ok(confirmation)
}
```

Learn more in the [workflows tutorial](../rust/tutorials/workflow-tutorial.md).

</TabItem>
</Tabs>

### Starting Workflows

In Temporal, workflows are started through a client connected to the Temporal server. The workflow task is then picked up by a worker, which executes the workflow logic.

In DBOS, workflows can be started directly within your application process. Alternatively, you can enqueue workflows from a separate process using the DBOS Client, which connects directly to the DBOS system database.

**Temporal:**
```python
client = await Client.connect("localhost:7233")
handle = await client.start_workflow(
    OrderWorkflow.run,
    order,
    id="order-123",
    task_queue="orders",
)
result = await handle.result()
```

**DBOS:**

<Tabs groupId="language" queryString="language">
<TabItem value="python" label="Python">

```python
# Starting a workflow from in your application
with SetWorkflowID("order-123"):
    handle = DBOS.start_workflow(order_workflow, order)
result = handle.get_result()
```

```python
# Starting a workflow from another application using the DBOS Client
client = DBOSClient(system_database_url=os.environ["DBOS_SYSTEM_DATABASE_URL"])
handle = client.enqueue({"workflow_name": "order_workflow", "queue_name": "orders"}, order)
result = handle.get_result()
```

Learn more in the [workflows tutorial](../python/tutorials/workflow-tutorial.md).

</TabItem>
<TabItem value="typescript" label="TypeScript">

```typescript
// Starting a workflow from in your application
const handle = await DBOS.startWorkflow(orderWorkflowFn, {workflowID: "order-123"})(order);
const result = await handle.getResult();
```

```typescript
// Starting a workflow from another application using the DBOS Client
const client = await DBOSClient.create({systemDatabaseUrl: process.env.DBOS_SYSTEM_DATABASE_URL!});
await client.enqueue<typeof orderWorkflow>(
    { workflowName: "orderWorkflow", queueName: "orders" },
    order,
);
```

Learn more in the [workflows tutorial](../typescript/tutorials/workflow-tutorial.md).

</TabItem>
<TabItem value="go" label="Go">

```go
// Starting a workflow from in your application
handle, err := dbos.RunWorkflow(dbosContext, OrderWorkflow, order, dbos.WithWorkflowID("order-123"))
result, err := handle.GetResult()
```

```go
// Starting a workflow from another application using the DBOS Client
client, err := dbos.NewClient(context.Background(), dbos.ClientConfig{
    DatabaseURL: os.Getenv("DBOS_SYSTEM_DATABASE_URL"),
})
handle, err := dbos.Enqueue[Order, string](client, "orders", "OrderWorkflow", order)
result, err := handle.GetResult()
```

Learn more in the [workflows tutorial](../golang/tutorials/workflow-tutorial.md).

</TabItem>
<TabItem value="java" label="Java">

```java
// Starting a workflow from in your application
WorkflowHandle<String, Exception> handle = dbos.startWorkflow(
    () -> proxy.orderWorkflow(order),
    new StartWorkflowOptions().withWorkflowId("order-123")
);
String result = handle.getResult();
```

```java
// Starting a workflow from another application using the DBOS Client
var client = new DBOSClient(dbUrl, dbUser, dbPassword);
var options = new EnqueueOptions("orderWorkflow", "com.example.OrderImpl", QueueName.of("orders"));
var handle = client.enqueueWorkflow(options, new Object[]{order});
Object result = handle.getResult();
```

Learn more in the [workflows tutorial](../java/tutorials/workflow-tutorial.md).

</TabItem>
<TabItem value="rust" label="Rust">

```rust
async fn start_order(
    order_workflow: &WorkflowRef<Order, String>,
    order: Order,
) -> dbos::Result<()> {
    // Starting a workflow from in your application
    let options = StartOptions {
        workflow_id: Some("order-123"),
        ..StartOptions::default()
    };
    let handle = order_workflow.start_with(order, options).await?;
    let result = handle.result().await?;
    Ok(())
}

async fn start_order_from_client(order: Order) -> dbos::Result<()> {
    // Starting a workflow from another application using the DBOS Client
    let client = Client::connect(ClientConfig::from_env()).await?;
    let handle: WorkflowHandle<String> = client.enqueue("order_workflow", "orders", order).await?;
    let result = handle.result().await?;
    Ok(())
}
```

Learn more in the [workflows tutorial](../rust/tutorials/workflow-tutorial.md).

</TabItem>
</Tabs>

### Workflow IDs and Idempotency

Both systems support workflow IDs to provide idempotent execution.

In Temporal, the workflow ID is passed when starting a workflow. In DBOS, you set the workflow ID before invoking the workflow. If a workflow with the same ID has already executed, DBOS returns the previously recorded result instead of running the workflow again.

One important difference is how workflow executions are identified. Temporal uniquely identifies an execution using a combination of workflow ID and run ID, so a workflow may have multiple run instances over time. DBOS, by contrast, treats each execution as uniquely identified by its workflow ID, so a workflow ID corresponds to exactly one execution.

<Tabs groupId="language" queryString="language">
<TabItem value="python" label="Python">

```python
with SetWorkflowID("payment-idempotency-key"):
    order_workflow(order)
```

Learn more in the [workflows tutorial](../python/tutorials/workflow-tutorial.md#workflow-ids-and-idempotency).

</TabItem>
<TabItem value="typescript" label="TypeScript">

```typescript
const handle = await DBOS.startWorkflow(orderWorkflowFn, {workflowID: "payment-idempotency-key"})(order);
```

Learn more in the [workflows tutorial](../typescript/tutorials/workflow-tutorial.md#workflow-ids-and-idempotency).

</TabItem>
<TabItem value="go" label="Go">

```go
handle, err := dbos.RunWorkflow(dbosContext, OrderWorkflow, order, dbos.WithWorkflowID("payment-idempotency-key"))
```

Learn more in the [workflows tutorial](../golang/tutorials/workflow-tutorial.md#workflow-ids-and-idempotency).

</TabItem>
<TabItem value="java" label="Java">

```java
dbos.startWorkflow(
    () -> proxy.orderWorkflow(order),
    new StartWorkflowOptions().withWorkflowId("payment-idempotency-key")
);
```

Learn more in the [workflows tutorial](../java/tutorials/workflow-tutorial.md#workflow-ids-and-idempotency).

</TabItem>
<TabItem value="rust" label="Rust">

```rust
async fn idempotent(order_workflow: &WorkflowRef<Order, String>, order: Order) -> dbos::Result<()> {
    let options = StartOptions {
        workflow_id: Some("payment-idempotency-key"),
        ..StartOptions::default()
    };
    order_workflow.start_with(order, options).await?;
    Ok(())
}
```

Learn more in the [workflows tutorial](../rust/tutorials/workflow-tutorial.md#workflow-ids-and-idempotency).

</TabItem>
</Tabs>

### Determinism

Both DBOS and Temporal require workflows to be deterministic. Non-deterministic operations (API calls, random numbers, current time) must happen inside activities/steps, not directly in the workflow function.

### Durable Timers

Temporal's `workflow.sleep()` maps directly to `DBOS.sleep()`. Both are durable and persist across restarts.

**Temporal:**
```python
await workflow.sleep(timedelta(hours=24))
```

**DBOS:**

<Tabs groupId="language" queryString="language">
<TabItem value="python" label="Python">

```python
DBOS.sleep(86400)  # seconds
```

Learn more in the [workflows tutorial](../python/tutorials/workflow-tutorial.md#durable-sleep).

</TabItem>
<TabItem value="typescript" label="TypeScript">

```typescript
await DBOS.sleep(86400000);  // milliseconds
```

Learn more in the [workflows tutorial](../typescript/tutorials/workflow-tutorial.md#durable-sleep).

</TabItem>
<TabItem value="go" label="Go">

```go
dbos.Sleep(ctx, 24 * time.Hour)
```

Learn more in the [workflows tutorial](../golang/tutorials/workflow-tutorial.md#durable-sleep).

</TabItem>
<TabItem value="java" label="Java">

```java
dbos.sleep(Duration.ofHours(24));
```

Learn more in the [workflows tutorial](../java/tutorials/workflow-tutorial.md#durable-sleep).

</TabItem>
<TabItem value="rust" label="Rust">

```rust
dbos::sleep(Duration::from_secs(24 * 60 * 60)).await?;
```

Learn more in the [workflows tutorial](../rust/tutorials/workflow-tutorial.md#durable-sleep).

</TabItem>
</Tabs>

### Continue-as-New &rarr; Durable Objects

A common pattern in Temporal is the "entity workflow": an extremely long-running workflow that acts as a durable object, such as a user session or an AI agent.
Applications interact with it via signals and queries, and it periodically calls `continue_as_new` to stay under Temporal's workflow history limits.

**Temporal:**
```python
@workflow.defn
class AgentWorkflow:
    def __init__(self) -> None:
        self.history: list[str] = []
        self.pending: list[str] = []

    @workflow.run
    async def run(self, history: list[str]) -> None:
        self.history = history
        while workflow.info().get_current_history_length() < 10_000:
            await workflow.wait_condition(lambda: len(self.pending) > 0)
            text = self.pending.pop(0)
            reply = await workflow.execute_activity(
                call_llm, self.history + [text], start_to_close_timeout=timedelta(minutes=1)
            )
            self.history += [text, reply]
        workflow.continue_as_new(self.history)

    @workflow.signal
    def on_message(self, text: str) -> None:
        self.pending.append(text)

    @workflow.query
    def get_history(self) -> list[str]:
        return self.history
```

In DBOS, build these entities as durable objects instead.
A durable object is addressed by an object ID, like the workflow ID of an entity workflow, but it isn't one long-running workflow.
Its state is a set of keys and values stored in Postgres, and each of its methods is a separate, short-lived workflow.
Because no workflow keeps running and its history never grows, you don't need `continue_as_new`.
Signals become method calls, sent through a per-object mailbox (a partitioned queue) so each object processes one message at a time, and queries become reads of the object's state.

**DBOS:**

<Tabs groupId="language" queryString="language">
<TabItem value="python" label="Python">

```python
@DBOS.durable_object("Agent")
class Agent(DurableObject):
    @DBOS.workflow()
    def on_message(self, text: str) -> str:
        history = self.state.get("history", default=[])
        reply = call_llm(history + [text])
        self.state.set("history", history + [text, reply])
        return reply

DBOS.register_queue("agent_mailbox", partition_concurrency=1)

# Sending a message (formerly a signal)
agent = Agent.ref("user-42")
with SetEnqueueOptions(queue_partition_key=agent.object_id):
    DBOS.enqueue_workflow("agent_mailbox", agent.on_message, "hello")

# Reading state (formerly a query)
history = Agent.ref("user-42").state.get("history", default=[])
```

Learn more in the [durable objects tutorial](../python/tutorials/durable-objects.md).

</TabItem>
<TabItem value="typescript" label="TypeScript">

```typescript
@DBOS.durableObject('Agent')
class Agent extends DurableObject {
  @DBOS.workflow()
  async onMessage(text: string): Promise<string> {
    const history = (await this.state.get<string[]>('history')) ?? [];
    const reply = await callLlm([...history, text]);
    await this.state.set('history', [...history, text, reply]);
    return reply;
  }
}

await DBOS.registerQueue('agent_mailbox', { partitionConcurrency: 1 });

// Sending a message (formerly a signal)
const agent = Agent.ref('user-42');
await DBOS.startWorkflow(agent, {
  queueName: 'agent_mailbox',
  enqueueOptions: { queuePartitionKey: agent.objectID },
}).onMessage('hello');

// Reading state (formerly a query)
const history = (await Agent.ref('user-42').state.get<string[]>('history')) ?? [];
```

Learn more in the [durable objects tutorial](../typescript/tutorials/durable-objects.md).

</TabItem>
<TabItem value="go" label="Go">

```go
type Agent struct {
    dbos.DurableObject
}

func (a *Agent) OnMessage(ctx dbos.Context, text string) (string, error) {
    history, _, err := dbos.GetObjectState[[]string](ctx, a, "history")
    if err != nil {
        return "", err
    }
    reply, err := dbos.RunAsStep(ctx, func(context.Context) (string, error) {
        return callLLM(append(history, text))
    })
    if err != nil {
        return "", err
    }
    return reply, dbos.SetObjectState(ctx, a, "history", append(history, text, reply))
}

// Before launch
dbos.RegisterDurableObject[Agent](ctx, "Agent", nil)
dbos.RegisterObjectWorkflow(ctx, (*Agent).OnMessage)
mailbox, err := dbos.RegisterQueue(ctx, "agent_mailbox", dbos.WithPartitionConcurrency(1))
if err != nil {
    return err
}

// Sending a message (formerly a signal) after launch
agent, err := dbos.Ref[Agent](ctx, "user-42")
if err != nil {
    return err
}
_, err = dbos.RunWorkflow(ctx, agent.OnMessage, "hello",
    dbos.WithRunObject(agent), dbos.WithQueue(mailbox),
    dbos.WithQueuePartitionKey(agent.ObjectID()))
if err != nil {
    return err
}

// Reading state (formerly a query)
history, found, err := dbos.GetObjectState[[]string](ctx, agent, "history")
```

Learn more in the [durable objects tutorial](../golang/tutorials/durable-objects.md).

</TabItem>
</Tabs>

## Activities &rarr; Steps

Temporal activities map to DBOS steps. Both are where side effects and non-deterministic operations happen.

The key architectural difference is how they are executed. In Temporal, activities are dispatched to workers, often running in separate processes, through the Temporal server. This introduces a network round trip between the workflow and the worker executing the activity. Temporal also supports local activities that run in the same process as the workflow, but they come with several limitations.

In DBOS, steps run in the same process as the workflow and are invoked like regular function calls. DBOS automatically checkpoints the step's result to your database, guaranteeing durability without requiring a separate worker process. Because execution happens in place, steps typically have lower latency and less overhead compared to remotely dispatched activities.

**Temporal:**
```python
@activity.defn
async def send_email(to: str, body: str) -> bool:
    response = requests.post(EMAIL_API, json={"to": to, "body": body})
    return response.ok
```

**DBOS:**

<Tabs groupId="language" queryString="language">
<TabItem value="python" label="Python">

```python
@DBOS.step()
def send_email(to: str, body: str) -> bool:
    response = requests.post(EMAIL_API, json={"to": to, "body": body})
    return response.ok
```

Learn more in the [steps tutorial](../python/tutorials/step-tutorial.md).

</TabItem>
<TabItem value="typescript" label="TypeScript">

```typescript
const sendEmail = DBOS.registerStep(async (to: string, body: string): Promise<boolean> => {
    const response = await fetch(EMAIL_API, {
        method: "POST",
        body: JSON.stringify({ to, body }),
    });
    return response.ok;
});
```

Learn more in the [steps tutorial](../typescript/tutorials/step-tutorial.md).

</TabItem>
<TabItem value="go" label="Go">

```go
// Steps are called inline using RunAsStep
result, err := dbos.RunAsStep(ctx, func(stepCtx context.Context) (bool, error) {
    return sendEmail(stepCtx, to, body)
}, dbos.WithStepName("sendEmail"))
```

Learn more in the [steps tutorial](../golang/tutorials/step-tutorial.md).

</TabItem>
<TabItem value="java" label="Java">

```java
// Steps are called inline using dbos.runStep
boolean result = dbos.runStep(() -> sendEmail(to, body), "sendEmail");
```

Learn more in the [steps tutorial](../java/tutorials/step-tutorial.md).

</TabItem>
<TabItem value="rust" label="Rust">

```rust
// Steps are called inline with dbos::step
let result = step("send_email", || send_email(&to, &body)).await?;
```

Learn more in the [steps tutorial](../rust/tutorials/step-tutorial.md).

</TabItem>
</Tabs>

### Retries

Both systems support configurable retries with exponential backoff. 

**Temporal**:
```python
result = await workflow.execute_activity(
    send_email,
    args=[to, body],
    start_to_close_timeout=timedelta(seconds=30),
    retry_policy=RetryPolicy(
        initial_interval=timedelta(seconds=1),
        backoff_coefficient=2.0,
        maximum_attempts=5,
    ),
)
```

**DBOS:**

<Tabs groupId="language" queryString="language">
<TabItem value="python" label="Python">

```python
@DBOS.step(retries_allowed=True, max_attempts=5, interval_seconds=1.0, backoff_rate=2.0)
def send_email(to: str, body: str) -> bool:
    response = requests.post(EMAIL_API, json={"to": to, "body": body})
    return response.ok
```

Learn more in the [steps tutorial](../python/tutorials/step-tutorial.md#configurable-retries).

</TabItem>
<TabItem value="typescript" label="TypeScript">

```typescript
const sendEmail = DBOS.registerStep(
    async (to: string, body: string): Promise<boolean> => {
        const response = await fetch(EMAIL_API, {
            method: "POST",
            body: JSON.stringify({ to, body }),
        });
        return response.ok;
    },
    { retriesAllowed: true, maxAttempts: 5, intervalSeconds: 1.0, backoffRate: 2.0 }
);
```

Learn more in the [steps tutorial](../typescript/tutorials/step-tutorial.md#configurable-retries).

</TabItem>
<TabItem value="go" label="Go">

```go
result, err := dbos.RunAsStep(ctx, func(stepCtx context.Context) (bool, error) {
    return sendEmail(stepCtx, to, body)
},
    dbos.WithStepName("sendEmail"),
    dbos.WithStepMaxRetries(5),
    dbos.WithBaseInterval(1 * time.Second),
    dbos.WithBackoffFactor(2.0),
)
```

Learn more in the [steps tutorial](../golang/tutorials/step-tutorial.md#configurable-retries).

</TabItem>
<TabItem value="java" label="Java">

```java
boolean result = dbos.runStep(
    () -> sendEmail(to, body),
    new StepOptions("sendEmail")
        .withMaxAttempts(5)
        .withRetryInterval(Duration.ofSeconds(1))
        .withBackoffRate(2.0)
);
```

Learn more in the [steps tutorial](../java/tutorials/step-tutorial.md#configurable-retries).

</TabItem>
<TabItem value="rust" label="Rust">

```rust
let options = StepOptions {
    max_attempts: 5,
    interval: Duration::from_secs(1),
    backoff_rate: 2.0,
    ..StepOptions::default()
};
let result = step_with("send_email", options, || send_email(&to, &body)).await?;
```

Learn more in the [steps tutorial](../rust/tutorials/step-tutorial.md#configurable-retries).

</TabItem>
</Tabs>

### Heartbeats

Temporal activities support heartbeats for long-running operations so the server knows the activity is still alive. DBOS does not require heartbeats because there is no central orchestrator monitoring activity execution; instead, steps run directly in your application process.

### Database Operations

DBOS provides a special type of step called a transaction that executes database operations in a single database transaction, co-committed with the DBOS checkpoint.
This provides exactly-once semantics for database writes, which is stronger than the at-least-once semantics offered by Temporal.

<Tabs groupId="language" queryString="language">
<TabItem value="python" label="Python">

Learn more in the [transactions tutorial](../python/tutorials/transaction-tutorial.md).

```python
import os
from dbos import SQLAlchemyDatasource
from sqlalchemy import text

ds = SQLAlchemyDatasource.create(os.environ["APP_DATABASE_URL"])

@ds.transaction()
def update_order_status(order_id: str, status: str) -> None:
    ds.sql_session().execute(
        text("UPDATE orders SET status = :status WHERE id = :id"),
        {"status": status, "id": order_id}
    )
```

</TabItem>
<TabItem value="typescript" label="TypeScript">

Learn more in the [transactions tutorial](../typescript/tutorials/transaction-tutorial.md).

```typescript
const dataSource = new KnexDataSource('app-db', {
    client: 'pg', connection: process.env.DBOS_DATABASE_URL
});

async function updateOrderStatus(orderId: string, status: string) {
    await dataSource.client('orders')
        .where({ id: orderId })
        .update({ status });
}
const updateOrderStatusTx = dataSource.registerTransaction(updateOrderStatus);
```

</TabItem>
</Tabs>

## Signals &rarr; Messages

Temporal signals allow external processes to send data to a running workflow. In DBOS, the equivalent mechanism is **messages (notifications)**, which external processes send using `send()` and workflows read using `recv()`.

**Temporal:**
```python
# In the workflow
@workflow.defn
class OrderWorkflow:
    def __init__(self):
        self.payment_status = None

    @workflow.signal
    async def payment_received(self, status: str):
        self.payment_status = status

    @workflow.run
    async def run(self, order: Order):
        # ... start order processing ...
        await workflow.wait_condition(lambda: self.payment_status is not None)
        if self.payment_status == "paid":
            # handle success
        else:
            # handle failure

# Sending the signal
handle = client.get_workflow_handle("order-123")
await handle.signal(OrderWorkflow.payment_received, "paid")
```

**DBOS:**

<Tabs groupId="language" queryString="language">
<TabItem value="python" label="Python">

```python
# In the workflow
@DBOS.workflow()
def order_workflow(order: Order):
    # ... start order processing ...
    payment_status = DBOS.recv("payment_status", timeout_seconds=3600)
    if payment_status is not None and payment_status == "paid":
        # handle success
    else:
        # handle failure

# Sending the message
DBOS.send("order-123", "paid", topic="payment_status")
```

Learn more in the [workflow communication tutorial](../python/tutorials/workflow-communication.md#workflow-messaging-and-notifications).

</TabItem>
<TabItem value="typescript" label="TypeScript">

```typescript
// In the workflow
async function orderWorkflow(order: Order) {
    // ... start order processing ...
    const paymentStatus = await DBOS.recv<string>("payment_status", 3600);
    if (paymentStatus !== null && paymentStatus === "paid") {
        // handle success
    } else {
        // handle failure
    }
}
const orderWorkflowFn = DBOS.registerWorkflow(orderWorkflow);

// Sending the message
await DBOS.send("order-123", "paid", "payment_status");
```

Learn more in the [workflow communication tutorial](../typescript/tutorials/workflow-communication.md#workflow-messaging-and-notifications).

</TabItem>
<TabItem value="go" label="Go">

```go
// In the workflow
func OrderWorkflow(ctx dbos.DBOSContext, order Order) (string, error) {
    // ... start order processing ...
    paymentStatus, err := dbos.Recv[string](ctx, "payment_status", 1*time.Hour)
    if err != nil {
        return "", err
    }
    if paymentStatus == "paid" {
        // handle success
    } else {
        // handle failure
    }
    // ...
}

// Sending the message
err := dbos.Send(dbosContext, "order-123", "paid", "payment_status")
```

Learn more in the [workflow communication tutorial](../golang/tutorials/workflow-communication.md#workflow-messaging-and-notifications).

</TabItem>
<TabItem value="java" label="Java">

```java
// In the workflow
@Workflow(name = "orderWorkflow")
public void orderWorkflow(Order order) {
    // ... start order processing ...
    Optional<String> paymentStatus = dbos.recv("payment_status", Duration.ofHours(1));
    if (paymentStatus.map("paid"::equals).orElse(false)) {
        // handle success
    } else {
        // handle failure
    }
}

// Sending the message
dbos.send("order-123", "paid", "payment_status");
```

Learn more in the [workflow communication tutorial](../java/tutorials/workflow-communication.md#workflow-messaging-and-notifications).

</TabItem>
<TabItem value="rust" label="Rust">

```rust
// In the workflow
async fn order_with_payment(order: Order) -> dbos::Result<()> {
    // ... start order processing ...
    let payment_status: Option<String> =
        dbos::recv(Some("payment_status"), Duration::from_secs(60 * 60)).await?;
    if payment_status.as_deref() == Some("paid") {
        // handle success
    } else {
        // handle failure
    }
    Ok(())
}

// Sending the message
async fn send_payment_status(dbos: &DBOS) -> dbos::Result<()> {
    let message = SendMessage {
        topic: Some("payment_status"),
        ..SendMessage::new("order-123", &"paid")
    };
    dbos.send_with(message, SendOptions::default()).await
}
```

Learn more in the [workflow communication tutorial](../rust/tutorials/workflow-communication.md#workflow-messaging-and-notifications).

</TabItem>
</Tabs>

Messages are persisted to the database, so they remain available even after the workflow completes.


## Queries &rarr; Events

Temporal queries allow external code to synchronously read the state of a workflow.
In DBOS, the equivalent mechanism is **events**, which workflows publish using `set_event()` and external processes read using `get_event()`.

**Temporal:**
```python
@workflow.defn
class OrderWorkflow:
    def __init__(self):
        self.progress = 0

    @workflow.query
    def get_progress(self) -> int:
        return self.progress

    @workflow.run
    async def run(self, order: Order):
        self.progress = 25
        await workflow.execute_activity(validate_order, order, ...)
        self.progress = 50
        # ...

# Querying workflow state
handle = client.get_workflow_handle("order-123")
progress = await handle.query(OrderWorkflow.get_progress)
```

**DBOS:**

<Tabs groupId="language" queryString="language">
<TabItem value="python" label="Python">

```python
@DBOS.workflow()
def order_workflow(order: Order):
    DBOS.set_event("progress", 25)
    validate_order(order)
    DBOS.set_event("progress", 50)
    # ...

# Reading workflow state
progress = DBOS.get_event("order-123", "progress")
```

Learn more in the [workflow communication tutorial](../python/tutorials/workflow-communication.md#workflow-events).

</TabItem>
<TabItem value="typescript" label="TypeScript">

```typescript
async function orderWorkflow(order: Order) {
    await DBOS.setEvent("progress", 25);
    await validateOrder(order);
    await DBOS.setEvent("progress", 50);
    // ...
}
const orderWorkflowFn = DBOS.registerWorkflow(orderWorkflow);

// Reading workflow state
const progress = await DBOS.getEvent<number>("order-123", "progress");
```

Learn more in the [workflow communication tutorial](../typescript/tutorials/workflow-communication.md#workflow-events).

</TabItem>
<TabItem value="go" label="Go">

```go
func OrderWorkflow(ctx dbos.DBOSContext, order Order) (string, error) {
    dbos.SetEvent(ctx, "progress", 25)
    // ... validate order ...
    dbos.SetEvent(ctx, "progress", 50)
    // ...
}

// Reading workflow state
progress, err := dbos.GetEvent[int](dbosContext, "order-123", "progress", 30*time.Second)
```

Learn more in the [workflow communication tutorial](../golang/tutorials/workflow-communication.md#workflow-events).

</TabItem>
<TabItem value="java" label="Java">

```java
@Workflow(name = "orderWorkflow")
public void orderWorkflow(Order order) {
    dbos.setEvent("progress", 25);
    // ... validate order ...
    dbos.setEvent("progress", 50);
    // ...
}

// Reading workflow state
Optional<Integer> progress = dbos.getEvent("order-123", "progress", Duration.ofSeconds(30));
```

Learn more in the [workflow communication tutorial](../java/tutorials/workflow-communication.md#workflow-events).

</TabItem>
<TabItem value="rust" label="Rust">

```rust
async fn order_with_progress(order: Order) -> dbos::Result<()> {
    dbos::set_event("progress", &25).await?;
    // ... validate order ...
    dbos::set_event("progress", &50).await?;
    // ...
    Ok(())
}

// Reading workflow state
async fn read_progress(dbos: &DBOS) -> dbos::Result<Option<i32>> {
    dbos.get_event("order-123", "progress", Duration::from_secs(30))
        .await
}
```

Learn more in the [workflow communication tutorial](../rust/tutorials/workflow-communication.md#workflow-events).

</TabItem>
</Tabs>

Events are persisted to the database, so they remain available even after the workflow completes.

## Task Queues &rarr; Queues

Temporal task queues control which workers execute which workflows. DBOS queues serve a similar purpose but also provide built-in advanced concurrency control and rate limiting.

**Temporal:**
```python
# Worker listens to a task queue
worker = Worker(
    client,
    task_queue="order-processing",
    workflows=[OrderWorkflow],
    activities=[validate_order, process_payment],
)
await worker.run()

# Start workflow on a specific queue
handle = await client.start_workflow(
    OrderWorkflow.run, order, id="order-123", task_queue="order-processing"
)
```

**DBOS:**

<Tabs groupId="language" queryString="language">
<TabItem value="python" label="Python">

```python
# Register a queue with concurrency limits
DBOS.register_queue("order-processing", global_concurrency=10)

# Enqueue a workflow
handle = DBOS.enqueue_workflow("order-processing", order_workflow, order)
result = handle.get_result()
```

Learn more in the [queues tutorial](../python/tutorials/queue-tutorial.md).

</TabItem>
<TabItem value="typescript" label="TypeScript">

```typescript
// Register a queue with concurrency limits
await DBOS.registerQueue("order-processing", { globalConcurrency: 10 });

// Enqueue a workflow
const handle = await DBOS.startWorkflow(orderWorkflowFn, { queueName: "order-processing" })(order);
const result = await handle.getResult();
```

Learn more in the [queues tutorial](../typescript/tutorials/queue-tutorial.md).

</TabItem>
<TabItem value="go" label="Go">

```go
// Define a queue with concurrency limits
queue := dbos.NewWorkflowQueue(dbosContext, "order-processing", dbos.WithGlobalConcurrency(10))

// Enqueue a workflow
handle, err := dbos.RunWorkflow(dbosContext, OrderWorkflow, order, dbos.WithQueue(queue.Name))
result, err := handle.GetResult()
```

Learn more in the [queues tutorial](../golang/tutorials/queue-tutorial.md).

</TabItem>
<TabItem value="java" label="Java">

```java
// Register a queue with concurrency limits (after dbos.launch())
dbos.registerQueue("order-processing", new QueueOptions().withConcurrency(10));

// Enqueue a workflow
WorkflowHandle<String, Exception> handle = dbos.startWorkflow(
    () -> proxy.orderWorkflow(order),
    new StartWorkflowOptions().withQueue("order-processing")
);
String result = handle.getResult();
```

Learn more in the [queues tutorial](../java/tutorials/queue-tutorial.md).

</TabItem>
<TabItem value="rust" label="Rust">

```rust
async fn queue_order(
    dbos: &DBOS,
    order_workflow: &WorkflowRef<Order, String>,
    order: Order,
) -> dbos::Result<()> {
    // Register a queue with concurrency limits (after dbos.launch())
    let options = QueueOptions {
        concurrency: Some(10),
        ..QueueOptions::default()
    };
    dbos.register_queue(
        "order-processing",
        options,
        QueueConflict::UpdateIfLatestVersion,
    )
    .await?;

    // Enqueue a workflow
    let options = StartOptions {
        queue: Some(QueueRequest::new("order-processing")),
        ..StartOptions::default()
    };
    let handle = order_workflow.start_with(order, options).await?;
    let result = handle.result().await?;
    Ok(())
}
```

Learn more in the [queues tutorial](../rust/tutorials/queue-tutorial.md).

</TabItem>
</Tabs>

DBOS queues provide features that Temporal task queues don't have out of the box:
- **Global concurrency limits**: Limit total concurrent executions across all workers.
- **Per-worker concurrency**: Limit concurrent executions per process.
- **Global rate limiting**: Limit executions per time period across all workers.
- **Partitioned queues**: Create per-tenant sub-queues with independent concurrency limits.
- **Priority**: Process higher-priority workflows first.
- **Deduplication**: Prevent duplicate workflows in the queue.
- **Debouncing**: Delay a workflow's execution until some time has passed since it was last called.

## Scheduled Workflows

Both DBOS and Temporal let you run workflows on a cron schedule:

**Temporal:**
```python
await client.create_schedule(
    "daily-report",
    Schedule(
        action=ScheduleActionStartWorkflow(
            DailyReportWorkflow.run,
            id="daily-report",
            task_queue="reports",
        ),
        spec=ScheduleSpec(cron_expressions=["0 9 * * *"]),
    ),
)
```

**DBOS:**

<Tabs groupId="language" queryString="language">
<TabItem value="python" label="Python">

```python
DBOS.create_schedule(
    schedule_name="daily-report",
    workflow_fn=daily_report_workflow,
    schedule="0 9 * * *",
)
```

DBOS schedules also support pausing, resuming, backfilling missed runs, and triggering immediate execution.
Learn more in the [scheduling tutorial](../python/tutorials/scheduled-workflows.md).

</TabItem>
<TabItem value="typescript" label="TypeScript">

```typescript
await DBOS.createSchedule({
    scheduleName: "daily-report",
    workflowFn: dailyReportWorkflow,
    schedule: "0 9 * * *",
});
```

DBOS schedules also support pausing, resuming, backfilling missed runs, and triggering immediate execution.
Learn more in the [scheduling tutorial](../typescript/tutorials/scheduled-workflows.md).

</TabItem>
</Tabs>

## Child Workflows

Both Temporal and DBOS support calling a child workflow from within another workflow.

**Temporal:**
```python
@workflow.defn
class ParentWorkflow:
    @workflow.run
    async def run(self):
        result = await workflow.execute_child_workflow(
            ChildWorkflow.run, args=[data]
        )
```

**DBOS:**

<Tabs groupId="language" queryString="language">
<TabItem value="python" label="Python">

```python
@DBOS.workflow()
def parent_workflow():
    # Call directly (runs inline)
    result = child_workflow(data)

    # Or start in background
    handle = DBOS.start_workflow(child_workflow, data)
    result = handle.get_result()
```

Learn more in the [workflows tutorial](../python/tutorials/workflow-tutorial.md#starting-workflows-in-the-background).

</TabItem>
<TabItem value="typescript" label="TypeScript">

```typescript
async function parentWorkflow() {
    // Call directly (runs inline)
    const result = await childWorkflowFn(data);

    // Or start in background
    const handle = await DBOS.startWorkflow(childWorkflowFn)(data);
    const result2 = await handle.getResult();
}
const parentWorkflowFn = DBOS.registerWorkflow(parentWorkflow);
```

Learn more in the [workflows tutorial](../typescript/tutorials/workflow-tutorial.md#starting-workflows-in-the-background).

</TabItem>
<TabItem value="go" label="Go">

```go
func ParentWorkflow(ctx dbos.DBOSContext, input string) (string, error) {
    // Start child workflow in background
    handle, err := dbos.RunWorkflow(ctx, ChildWorkflow, data)
    if err != nil {
        return "", err
    }
    result, err := handle.GetResult()
    return result, err
}
```

Learn more in the [workflows tutorial](../golang/tutorials/workflow-tutorial.md).

</TabItem>
<TabItem value="java" label="Java">

```java
@Workflow(name = "parentWorkflow")
public String parentWorkflow() {
    // Call directly (runs inline)
    String result = proxy.childWorkflow(data);

    // Or start in background
    WorkflowHandle<String, Exception> handle = dbos.startWorkflow(
        () -> proxy.childWorkflow(data),
        new StartWorkflowOptions()
    );
    return handle.getResult();
}
```

Learn more in the [workflows tutorial](../java/tutorials/workflow-tutorial.md#starting-workflows-in-the-background).

</TabItem>
<TabItem value="rust" label="Rust">

```rust
async fn parent_workflow(child: WorkflowRef<String, String>) -> dbos::Result<String> {
    // Run a child workflow and wait for its result
    let result = child.run("data".to_owned()).await?;

    // Or start it in the background
    let handle = child.start("data".to_owned()).await?;
    handle.result().await
}
```

Learn more in the [workflows tutorial](../rust/tutorials/workflow-tutorial.md).

</TabItem>
</Tabs>

## Codecs and Encryption

In Temporal, you can define a codec to encrypt workflow information before it is stored on a Temporal server to limit Temporal's access to sensitive data.
In DBOS, this is rarely necessary because data is stored **only** in your own database.
However, if it is necessary to store sensitive data encrypted, you can use a custom serializer ([Python](../python/reference/contexts.md#custom-serialization), [TypeScript](../typescript/reference/configuration.md#custom-serialization), [Rust](../rust/tutorials/serialization.md#custom-serializers)) to encrypt your data before storing it and decrypt it before retrieving it.

## Large Payloads

Temporal limits the size of workflow and activity payloads, so large data is usually stored in blob storage and passed by reference (the "claim check" pattern), often implemented with a custom codec.
In DBOS, use external storage ([Python](../python/tutorials/external-storage.md), [TypeScript](../typescript/tutorials/external-storage.md), [Go](../golang/tutorials/external-storage.md), [Rust](../rust/tutorials/external-storage.md)) instead: DBOS keeps large objects in a separate store such as Amazon S3 and checkpoints only a small reference to each one.

## What's Different in DBOS

### No Orchestration Server

DBOS has no central server to manage, operate, or scale. Your workflows run in your application process and checkpoint directly to your database. This eliminates a major source of operational complexity and latency.

### Fork

DBOS can [fork a workflow](../python/tutorials/workflow-management.md) from a specific step, re-executing it from that point. This is powerful for recovering from failures, for example, restarting thousands of failed workflows from a specific step after an outage is resolved.

### Workflow Streaming

DBOS provides [streaming](../python/tutorials/workflow-communication.md#workflow-streaming), an append-only stream that workflows can write to and clients can read from in real time. This is useful for streaming LLM outputs, progress updates, or real-time data from long-running workflows.

### Database Integration & SQL-Based Introspection

DBOS integrates deeply with your database.
For example, you can [enqueue workflows directly from Postgres PL/pgSQL function](./portable-workflows.md#per-workflow-enqueue).
You can also use [transactional steps](#database-operations) to perform database operations in workflows with exactly-once semantics.

Moreover, because all workflow state is stored in your database, you can query it with SQL.
DBOS also provides programmatic APIs to [list, search, and manage workflows](../python/tutorials/workflow-management.md) by status, name, time, queue, or custom properties.

### Queue Flow Control

Using DBOS queues, you can manage how many workflows can execute concurrently (globally, per-worker, and per-tenant) as well as which workers can execute which workflows.
Temporal does not have comparable queueing or flow control abstractions, making it harder to control when and where workflows execute.

## Automating Temporal -> DBOS Migration

With coding agents, you can largely automate a migration from Temporal to DBOS.
To do this, we recommend using the DBOS agent skills to give your coding agent access to the latest information on DBOS:

- [Develop with AI in Python](../python/prompting.md)
- [Develop with AI in TypeScript](../typescript/prompting.md)
- [Develop with AI in Go](../golang/prompting.md)
- [Develop with AI in Java](../java/prompting.md)
