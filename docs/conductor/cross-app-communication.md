---
sidebar_position: 15
title: Cross-App Communication
description: Start workflows and exchange messages between DBOS applications on separate networks or clouds through DBOS Conductor, without sharing database access.
---

A DBOS application can interact with another DBOS application through Conductor, without access to that application's system database.
It uses a [DBOS client](#connecting-to-another-application) to enqueue workflows in another application, wait for their results, exchange messages and events with them, and manage them.
This is useful when:

- **Applications run in separate networks.** Both applications only open outbound connections to Conductor, so they can communicate across private networks, clouds, or accounts.
- **Applications shouldn't share a database.** Each application keeps sole access to its own system database. Other applications reach it only through the operations Conductor supports.
- **Applications are written in different languages.** A Python application can call a TypeScript application, a Go application can call a Python one, and so on.
- **Access must be controlled.** Every request is [authenticated, authorized](./permissions.md), and [audited](./audit-logs.md), so you can give each caller access to exactly the applications it needs.

Throughout this page, we'll use a running example: an online **storefront** that sends each order to a separate **fulfillment service**.
The fulfillment service, registered in Conductor as `fulfillment`, processes each order in a `process_order` workflow on its `orders` queue.
The storefront enqueues that workflow, tracks it, and cancels it if the customer cancels the order.

## Connecting to Another Application

You can connect to another application by creating a DBOS client with the application's name and a Conductor API key.
The target application must be connected to Conductor, and the key must be [scoped](./permissions.md#permissions-and-application-scope) to it with both the `application.read` and `application.write` permissions.
You can create keys in the [DBOS Console](https://console.dbos.dev/settings/apikey).
For example:

<Tabs groupId="language" queryString="language">
<TabItem value="python" label="Python">

```python
import os
from dbos import DBOSClient

client = DBOSClient(
    conductor_key=os.environ["DBOS_CONDUCTOR_KEY"],
    application_name="fulfillment",
)
```

Requires `dbos[enterprise]`. See [Connecting Through Conductor](../python/reference/client.md#connecting-through-conductor) for all options.

</TabItem>
<TabItem value="typescript" label="TypeScript">

```typescript
import { DBOSClient } from "@dbos-inc/dbos-sdk";

const client = await DBOSClient.create({
  conductorKey: process.env.DBOS_CONDUCTOR_KEY!,
  applicationName: "fulfillment",
});
```

Requires `@dbos-inc/dbos-enterprise`. See [Connecting Through Conductor](../typescript/reference/client.md#connecting-through-conductor) for all options.

</TabItem>
<TabItem value="go" label="Go">

```go
import (
    "context"
    "os"

    "github.com/dbos-inc/dbos-transact-golang/dbos"
    _ "go.dbos.dev/dbos-enterprise-go"
)

client, err := dbos.NewClient(context.Background(), dbos.ClientConfig{
    AppName:         "fulfillment",
    ConductorAPIKey: os.Getenv("DBOS_CONDUCTOR_KEY"),
})
```

See [Connecting Through Conductor](../golang/reference/dbos-context.md#connecting-through-conductor) for all options.

</TabItem>
<TabItem value="rust" label="Rust">

```rust
use dbos::{Client, ClientConfig};

let config = ClientConfig::conductor(
    std::env::var("DBOS_CONDUCTOR_KEY")?,
    "fulfillment",
    dbos_enterprise::enterprise(),
);
let client = Client::connect(config).await?;
```

Requires the `dbos-enterprise` crate. See [Connecting Through Conductor](../rust/reference/client.md#connecting-through-conductor) for all options.

</TabItem>
</Tabs>

You can use the client anywhere in the calling application.
In a workflow, each client call is a checkpointed step, so it isn't repeated if the workflow is recovered.

## Interacting with Another Application

### Enqueueing Workflows

To start a workflow in another application, enqueue it by name on one of that application's queues.
The client returns a handle you can use to wait for the workflow's result.
For example, when a customer places an order, the storefront enqueues `process_order`, using the order ID as the workflow ID so the same order is never processed twice:

<Tabs groupId="language" queryString="language">
<TabItem value="python" label="Python">

```python
handle = client.enqueue(
    {"queue_name": "orders", "workflow_name": "process_order", "workflow_id": order_id},
    order,
)
result = handle.get_result()
```

</TabItem>
<TabItem value="typescript" label="TypeScript">

```typescript
const handle = await client.enqueue(
  { queueName: "orders", workflowName: "process_order", workflowID: orderID },
  order,
);
const result = await handle.getResult();
```

</TabItem>
<TabItem value="go" label="Go">

```go
handle, err := dbos.Enqueue[string](client, "orders", "process_order", order,
    dbos.WithEnqueueWorkflowID(orderID))
if err != nil {
    return err
}
result, err := handle.GetResult()
```

</TabItem>
<TabItem value="rust" label="Rust">

```rust
use dbos::{EnqueueOptions, WorkflowHandle};

let options = EnqueueOptions {
    workflow_id: Some(order_id.as_str()),
    ..EnqueueOptions::new("orders")
};
let handle: WorkflowHandle<String> = client.enqueue_with("process_order", &order, options).await?;
let result = handle.result().await?;
```

</TabItem>
</Tabs>

The queue must already exist in the target application.

### Messages and Events

You can send messages to workflows in another application and read the events they publish.
For example, the storefront can send a new delivery address to an order's workflow, and wait for the workflow to publish the order's tracking number:

<Tabs groupId="language" queryString="language">
<TabItem value="python" label="Python">

```python
client.send(order_id, new_address, topic="address_update")
tracking_number = client.get_event(order_id, "tracking_number", timeout_seconds=60)
```

</TabItem>
<TabItem value="typescript" label="TypeScript">

```typescript
await client.send(orderID, newAddress, "address_update");
const trackingNumber = await client.getEvent<string>(orderID, "tracking_number", { timeoutSeconds: 60 });
```

</TabItem>
<TabItem value="go" label="Go">

```go
err := dbos.Send(client, orderID, newAddress, "address_update")
if err != nil {
    return err
}
trackingNumber, err := dbos.GetEvent[string](client, orderID, "tracking_number", 60*time.Second)
```

</TabItem>
<TabItem value="rust" label="Rust">

```rust
use dbos::{SendMessage, SendOptions};
use std::time::Duration;

let message = SendMessage {
    topic: Some("address_update"),
    ..SendMessage::new(&order_id, &new_address)
};
client.send_with(message, SendOptions::default()).await?;
let tracking_number: Option<String> =
    client.get_event(&order_id, "tracking_number", Duration::from_secs(60)).await?;
```

</TabItem>
</Tabs>

### Managing Workflows

You can also check on and manage another application's workflows.
For example, the storefront can show a customer the status of their order, and cancel its workflow if the customer cancels the order:

<Tabs groupId="language" queryString="language">
<TabItem value="python" label="Python">

```python
status = client.retrieve_workflow(order_id).get_status()
print(status.status)  # For example, "PENDING"

client.cancel_workflow(order_id)
```

</TabItem>
<TabItem value="typescript" label="TypeScript">

```typescript
const status = await client.retrieveWorkflow(orderID).getStatus();
console.log(status?.status); // For example, "PENDING"

await client.cancelWorkflow(orderID);
```

</TabItem>
<TabItem value="go" label="Go">

```go
handle, err := dbos.RetrieveWorkflow[string](client, orderID)
if err != nil {
    return err
}
status, err := handle.GetStatus()
if err != nil {
    return err
}
log.Print(status.Status) // For example, PENDING

err = dbos.CancelWorkflow(client, orderID)
```

</TabItem>
<TabItem value="rust" label="Rust">

```rust
if let Some(status) = client.workflow_status(&order_id).await? {
    println!("{:?}", status.status); // For example, Pending
}

client.cancel(&order_id).await?;
```

</TabItem>
</Tabs>

See [Supported Operations and Limitations](#supported-operations-and-limitations) for everything you can do through Conductor.

### Communicating Across Languages

If the two applications are written in different languages, use [portable JSON](../explanations/portable-workflows.md#using-portable-serialization) for workflow inputs and results, messages, and events, so each application can read what the other writes.

## Supported Operations and Limitations

**Supported operations**

- Enqueue workflows on an existing queue, check their status, and wait for results.
- Send messages to workflows and read workflow events.
- List workflows, filter by queue, and inspect workflow steps.
- Cancel, resume, delete, fork, or rewind workflows.
- Update workflow attributes and change when a delayed workflow starts.

**Limitations**

- **Database access.** To manage queues, schedules, or application versions, connect the client directly to the system database.
- **Availability.** At least one healthy executor of the target application must be connected and running an SDK version that supports Conductor clients. If none is available, the request fails, even when enqueueing a workflow.
- **Retries.** The DBOS client doesn't automatically retry failed requests through Conductor, so the caller is responsible for retries.
  By default, DBOS generates a workflow ID for each enqueue and an idempotency key for each send. These values are stable across replays of the same workflow step, but a manual retry is a new call.
  To prevent duplicates if a response is lost, supply the same ID or key on the first attempt and every retry.
- **Metadata-only mode.** If the target application enables [metadata-only mode](./overview.md#metadata-only-mode), you can check workflow status, but you can't read workflow inputs, results, errors, or events.

## How It Works

The client and every executor of the target application open outbound WebSocket connections to Conductor.
When the client makes a request, Conductor forwards it to a healthy executor of the target application, which carries it out against its own system database, and Conductor relays the response back to the client.

<img src="/img/architecture/cross-app-communication.svg" alt="The storefront's DBOS client and the fulfillment service's executor communicate through Conductor over WebSockets. Only the executor connects to the fulfillment service's system database." width="800" className="custom-img"/>

Conductor relays workflow inputs, results, and messages exactly as DBOS serializes them, without decoding them.
To ensure Conductor never sees the plaintext, configure both the client and the target application to use a custom serializer that encrypts payloads before sending them and decrypts them on receipt.
