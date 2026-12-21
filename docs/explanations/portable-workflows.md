---
sidebar_position: 15
title: Cross-Language Interaction
description: Start and message durable workflows across Python, TypeScript, Go, Java, and Rust applications using the portable JSON serialization format in DBOS.
---

A DBOS client in one language can enqueue workflows, send messages, and read events in an application written in another language.
The client can connect directly to the application's [system database](./system-tables.md).
With Python, TypeScript, Go, and Rust, it can also [connect through Conductor](../conductor/cross-app-communication.md) using the application's name and an API key.
Applications in different languages can also [share a single system database](./sharing-a-system-database.md).
However, each language has a native serialization format that the other languages can't read.
The **portable JSON** serialization format solves this by providing a common data representation that all SDKs can read and write, and can even be read and written from the database without any DBOS code at all.

## Default Serialization Is Language-Specific

By default, each DBOS SDK serializes data using its language's default format.
These default formats are chosen for their fidelity to the wide range of data structures and objects available in each language:

| Language   | Default Format      | Format Name     |
|------------|---------------------|-----------------|
| Python     | pickle              | `py_pickle`     |
| TypeScript | SuperJSON           | `js_superjson`  |
| Go         | encoding/json       | `DBOS_JSON`     |
| Java       | Jackson             | `java_jackson`  |
| Rust       | serde_json          | `rust_serde`    |

As the set of data structures and classes varies from language to language, data written in one language's default format cannot be read by the other languages.
For example, a Python workflow that writes an event using pickle produces a binary blob that TypeScript and Java can't deserialize.

## Portable JSON Format

The `portable_json` format is straightforward use of JSON that all SDKs can read and write.
While a smaller subset of language constructs can be serialized, any DBOS application in any language can read or write it.

**Supported types:**
- JSON primitives: `null`, booleans, numbers, and strings
- JSON arrays (ordered lists of JSON values)
- JSON objects (maps with strings as keys and JSON values)

**Type conversions:**
Some language built-in and library types are mapped to equivalent JSON constructs.
When these values are decoded, the recipient must restore them to the appropriate language equivalent.

- Date/time values are converted to [RFC 3339](https://www.rfc-editor.org/rfc/rfc3339) UTC strings (e.g., `"2025-06-15T14:30:00.000Z"`)

| Language   | Type                   | Portable Representation |
|------------|------------------------|-------------------------|
| Python     | `datetime`             | RFC 3339 UTC string     |
| Python     | `date`                 | ISO 8601 string         |
| Python     | `Decimal`              | Numeric string          |
| Python     | `set`, `tuple`         | JSON array              |
| Go         | `time.Time`            | RFC 3339 UTC string     |
| Java       | `Instant`              | RFC 3339 UTC string     |
| Java       | `BigDecimal`           | Numeric string          |
| TypeScript | `Date`                 | RFC 3339 UTC string     |
| TypeScript | `BigInt`               | Numeric string          |
| TypeScript | `Map` (string keys)    | JSON object             |
| TypeScript | `Set`                  | JSON array              |

## Using Portable Serialization

You can opt in to portable serialization at the workflow or operation level.
Workflows started with portable serialization return their results or exceptions in portable format.
Workflows started with portable serialization also write their events and streams in portable JSON by default, but this can be overridden for each operation.

### Per-Workflow (Enqueue)

When enqueuing or starting a workflow from a `DBOSClient`, or when enqueueing a workflow to another application [sharing the same system database](./sharing-a-system-database.md), set the serialization format in the enqueue options.
This ensures the workflow's arguments are serialized in portable format that can be read by the target language.
If multiple applications [share the system database](./sharing-a-system-database.md), also name the application that owns the workflow, so that application runs it.

You can also enqueue a workflow using the PL/pgSQL function [`dbos.enqueue_workflow`](system-tables.md#dbosenqueue_workflow).
Only portable serialization is allowed when enqueuing using PL/pgSQL.

<Tabs groupId="language">
<TabItem value="python" label="Python">

```python
from dbos import DBOSClient, WorkflowSerializationFormat

client = DBOSClient(
    system_database_url=db_url,
    # The name of the application that implements process_order
    application_name="order-service",
)
handle = client.enqueue(
    {
        "workflow_name": "process_order",
        "queue_name": "orders",
        "serialization_type": WorkflowSerializationFormat.PORTABLE,
    },
    "order-123",
)
```

</TabItem>
<TabItem value="typescript" label="TypeScript">

```typescript
import { DBOSClient } from "@dbos-inc/dbos-sdk";

const client = await DBOSClient.create({
    systemDatabaseUrl: process.env.DBOS_SYSTEM_DATABASE_URL!,
    // The name of the application that implements process_order
    applicationName: "order-service",
});
const handle = await client.enqueue(
    {
        workflowName: "process_order",
        queueName: "orders",
        serializationType: "portable",
    },
    "order-123",
);
```

</TabItem>
<TabItem value="java" label="Java">

```java
import dev.dbos.transact.DBOSClient;
import dev.dbos.transact.EnqueueOptions;
import dev.dbos.transact.workflow.QueueName;
import dev.dbos.transact.workflow.SerializationStrategy;

var client = new DBOSClient(dbUrl, dbUser, dbPassword);
var options = new EnqueueOptions("process_order", QueueName.of("orders"))
    // The name of the application that implements process_order
    .withApplicationName("order-service")
    .withSerialization(SerializationStrategy.PORTABLE);
var handle = client.enqueueWorkflow(options, new Object[] {"order-123"});
```

</TabItem>
<TabItem value="rust" label="Rust">

```rust
async fn enqueue_portable() -> dbos::Result<()> {
    let client = Client::connect(ClientConfig::from_env()).await?;
    let options = EnqueueOptions {
        // The name of the application that implements process_order
        app_name: Some("order-service"),
        serialization: SerializationFormat::Portable,
        ..EnqueueOptions::new("orders")
    };
    let handle: WorkflowHandle<String> = client
        .enqueue_with("process_order", "order-123", options)
        .await?;
    Ok(())
}
```

</TabItem>
<TabItem value="golang" label="Go">

```go
import "github.com/dbos-inc/dbos-transact-golang/dbos"

client, _ := dbos.NewClient(context.Background(), dbos.ClientConfig{
    DatabaseURL: os.Getenv("DBOS_SYSTEM_DATABASE_URL"),
    // The name of the application that implements process_order
    AppName:     "order-service",
})
// In Go, use dbos.PortableWorkflowArgs to request a portable enqueue
args := dbos.PortableWorkflowArgs{
    PositionalArgs: []any{"order-123"},
}
handle, err := dbos.Enqueue[any](
    client, "orders", "process_order", args,
)
```

</TabItem>
<TabItem value="plpgsql" label="PL/pgSQL">

```sql
DECLARE workflow_id text;
workflow_id := dbos.enqueue_workflow(
    workflow_name => 'processOrder',
    class_name => 'com.example.OrderProcessor',
    queue_name => 'orders',
    positional_args => ARRAY['"order-123"'::json]
);
```

</TabItem>
</Tabs>

### Per-Workflow (via Annotation or Decorator)

You can set the serialization strategy directly on the workflow annotation or decorator so that the workflow uses portable serialization by default when started:

<Tabs groupId="language">
<TabItem value="python" label="Python">

```python
from dbos import DBOS, WorkflowSerializationFormat

@DBOS.workflow(serialization_type=WorkflowSerializationFormat.PORTABLE)
def process_order(order_id: str):
    # All inputs, outputs, events, and streams for this workflow
    # use portable JSON serialization by default
    return f"processed: {order_id}"
```

</TabItem>
<TabItem value="typescript" label="TypeScript">

Using a decorator:

```typescript
import { DBOS } from "@dbos-inc/dbos-sdk";

export class Orders {
  @DBOS.workflow({ serialization: "portable" })
  static async processOrder(orderId: string): Promise<string> {
    // All inputs, outputs, events, and streams for this workflow
    // use portable JSON serialization by default
    return `processed: ${orderId}`;
  }
}
```

Or using `registerWorkflow`:

```typescript
async function processOrder(orderId: string): Promise<string> {
  return `processed: ${orderId}`;
}
const processOrderWorkflow = DBOS.registerWorkflow(processOrder, {
  name: "processOrder",
  serialization: "portable",
});
```

</TabItem>
<TabItem value="golang" label="Go">

Register the workflow with [`WithWorkflowPortable`](../golang/reference/workflows-steps.md#withworkflowportable) to use portable JSON for all starts from this process.

```go
dbos.RegisterWorkflow(dbosContext, processOrder, dbos.WithWorkflowPortable())
```

For a single invocation, pass [`WithPortableWorkflow`](../golang/reference/workflows-steps.md#withportableworkflow) to `RunWorkflow`.

```go
handle, err := dbos.RunWorkflow(dbosContext, processOrder, "order-123",
    dbos.WithPortableWorkflow(),
)
```

</TabItem>
<TabItem value="java" label="Java">

```java
import dev.dbos.transact.workflow.SerializationStrategy;
import dev.dbos.transact.workflow.Workflow;

@Workflow(serializationStrategy = SerializationStrategy.PORTABLE)
public String processOrder(String orderId) {
    // All inputs, outputs, events, and streams for this workflow
    // use portable JSON serialization by default
    return "processed: " + orderId;
}
```

</TabItem>
<TabItem value="rust" label="Rust">

```rust
fn register_process_order(dbos: &DBOS) -> dbos::Result<WorkflowRef<String, String>> {
    // All inputs, outputs and errors of this workflow, and the events, messages
    // and streams it writes, use portable JSON serialization by default
    dbos.register_workflow_with(
        "process_order",
        dbos::WorkflowOptions {
            serialization: SerializationFormat::Portable,
            ..dbos::WorkflowOptions::default()
        },
        |order_id: String| async move { Ok::<_, dbos::Error>(format!("processed: {order_id}")) },
    )
}
```

</TabItem>
</Tabs>

:::note
The default serialization strategy only affects invocations that are aware of the annotation / decorator.  This makes the default useful for unit testing, but the actual serialization strategy used will depend on how the workflow is enqueued by the client.
:::


### For Workflow Communication

Setting the serialization format at the workflow level affects the default for `setEvent` and `writeStream`.
However, individual operations can override this&mdash;for example, a workflow running with native serialization may want to publish a specific event in portable format for cross-language consumption, or a portable workflow may need to record an event with the greater flexibility afforded by the native serializer.
Each language's `setEvent` and `writeStream` methods accept a serialization parameter for this purpose.

`send` is a special case, because messages target a different workflow and the sender does not know what serialization that workflow expects.
In every language, a `send` from inside a workflow defaults to that workflow's serialization format.
You should therefore always set the serialization format explicitly on `send` when communicating cross-language.

You can also send a message to a workflow using the PL/pgSQL function [`dbos.send_message`](system-tables.md#dbossend_message).
Only portable serialization is allowed when sending a message using PL/pgSQL. 
Note, there is no PL/pgSQL version of `setEvent` or `writeStream`.

:::info
Step outputs always use the native serializer regardless of the workflow's serialization strategy.
Steps are internal to a workflow and are not read by other languages, so the native serializer's greater flexibility is preferred.
:::

<Tabs groupId="language">
<TabItem value="python" label="Python">

```python
from dbos import DBOS, WorkflowSerializationFormat

# Send a message readable by any language
DBOS.send(
    destination_id="workflow-123",
    message={"status": "complete", "count": 42},
    topic="updates",
    serialization_type=WorkflowSerializationFormat.PORTABLE,
)

# Set an event readable by any language
DBOS.set_event(
    "progress",
    {"percent": 75},
    serialization_type=WorkflowSerializationFormat.PORTABLE,
)

# Write to a stream readable by any language
DBOS.write_stream(
    "results",
    {"item": "processed"},
    serialization_type=WorkflowSerializationFormat.PORTABLE,
)
```

</TabItem>
<TabItem value="typescript" label="TypeScript">

```typescript
import { DBOS } from "@dbos-inc/dbos-sdk";

// Send a message readable by any language
await DBOS.send(
  "workflow-123",
  { status: "complete", count: 42 },
  "updates",
  undefined, // idempotencyKey
  { serializationType: "portable" }
);

// Set an event readable by any language
await DBOS.setEvent(
  "progress",
  { percent: 75 },
  { serializationType: "portable" }
);

// Write to a stream readable by any language
await DBOS.writeStream(
  "results",
  { item: "processed" },
  { serializationType: "portable" }
);
```

</TabItem>
<TabItem value="golang" label="Go">

```go
import "github.com/dbos-inc/dbos-transact-golang/dbos"

// Send a message readable by any language
dbos.Send(ctx, "workflow-123",
    map[string]any{"status": "complete", "count": 42},
    "updates",
    dbos.WithPortableSend(),
)

// Set an event readable by any language
dbos.SetEvent(ctx, "progress",
    map[string]any{"percent": 75},
    dbos.WithPortableSetEvent(),
)

// Write to a stream readable by any language
dbos.WriteStream(ctx, "results",
    map[string]any{"item": "processed"},
    dbos.WithPortableWriteStream(),
)
```

</TabItem>
<TabItem value="java" label="Java">

```java
import dev.dbos.transact.DBOS;
import dev.dbos.transact.workflow.SerializationStrategy;

// Send a message readable by any language
dbos.send(
    "workflow-123",
    Map.of("status", "complete", "count", 42),
    "updates",
    null, // idempotencyKey
    SerializationStrategy.PORTABLE
);

// Set an event readable by any language
dbos.setEvent(
    "progress",
    Map.of("percent", 75),
    SerializationStrategy.PORTABLE
);
```

</TabItem>
<TabItem value="rust" label="Rust">

```rust
async fn portable_communication(dbos: &DBOS) -> dbos::Result<()> {
    let portable = || SendOptions {
        serialization: SerializationFormat::Portable,
        ..SendOptions::default()
    };
    // Send a message readable by any language
    let update = serde_json::json!({"status": "complete", "count": 42});
    let message = SendMessage {
        topic: Some("updates"),
        ..SendMessage::new("workflow-123", &update)
    };
    dbos.send_with(message, portable()).await?;
    Ok(())
}

async fn portable_writes(_: ()) -> dbos::Result<()> {
    // Inside a workflow: set an event readable by any language
    let progress = serde_json::json!({"percent": 75});
    dbos::set_event_with(
        "progress",
        &progress,
        SetEventOptions {
            serialization: SerializationFormat::Portable,
        },
    )
    .await?;

    // Write to a stream readable by any language
    dbos::write_stream_with(
        "results",
        &serde_json::json!({"item": 1}),
        WriteStreamOptions {
            serialization: SerializationFormat::Portable,
        },
    )
    .await?;
    Ok(())
}
```

</TabItem>
<TabItem value="plpgsql" label="PL/pgSQL">

```sql
PERFORM dbos.send_message(
    destination_id => 'workflow-123',
    message => '{"status": "complete", "count": 42}'::json,
    topic => 'updates'
);
```

</TabItem>
</Tabs>

## Portable Errors

When a workflow using portable serialization fails, its error is serialized in a standard JSON structure that all languages can inspect:

```json
{
  "name": "ValueError",
  "message": "Order not found",
  "code": 404,
  "data": {"orderId": "order-123"}
}
```

| Field     | Type                 | Description                            |
|-----------|----------------------|----------------------------------------|
| `name`    | string               | The error type/class name              |
| `message` | string               | Human-readable error message           |
| `code`    | number, string, null | Optional application-specific error code |
| `data`    | any JSON value, null | Optional structured error details      |

### Raising Portable Errors

You can explicitly raise a portable error from a workflow:

<Tabs groupId="language">
<TabItem value="python" label="Python">

```python
from dbos import PortableWorkflowError

raise PortableWorkflowError(
    message="Order not found",
    name="NotFoundError",
    code=404,
    data={"orderId": "order-123"},
)
```

</TabItem>
<TabItem value="typescript" label="TypeScript">

```typescript
import { PortableWorkflowError } from "@dbos-inc/dbos-sdk";

throw new PortableWorkflowError(
  "Order not found",
  "NotFoundError",
  404,
  { orderId: "order-123" },
);
```

</TabItem>
<TabItem value="golang" label="Go">

```go
import "github.com/dbos-inc/dbos-transact-golang/dbos"

return nil, &dbos.PortableWorkflowError{
    Name:    "NotFoundError",
    Message: "Order not found",
    Code:    404,
    Data:    map[string]any{"orderId": "order-123"},
}
```

</TabItem>
<TabItem value="java" label="Java">

```java
import dev.dbos.transact.json.PortableWorkflowException;

throw new PortableWorkflowException(
    "Order not found",
    "NotFoundError",
    404,
    Map.of("orderId", "order-123")
);
```

</TabItem>
<TabItem value="rust" label="Rust">

```rust
async fn find_order(order_id: String) -> dbos::Result<String> {
    Err(dbos::Error::Portable {
        name: "NotFoundError".to_owned(),
        message: "Order not found".to_owned(),
        code: Some(404.into()),
        data: Some(serde_json::json!({"orderId": order_id})),
    })
}
```

An application error returned from a portable workflow is also written portably: `name` is the error's Rust type name, `message` its `Display` text, and `data` its fields.

</TabItem>
</Tabs>

### Reading Portable Errors

When a workflow that used portable serialization fails, other languages receive the error as a `PortableWorkflowError` (Python/TS/Go) or `PortableWorkflowException` (Java) with the `name`, `message`, `code`, and `data` fields populated.

If a workflow fails with a non-portable exception while using portable serialization, DBOS automatically converts it to the portable error format on a best-effort basis, extracting the error type name, message, and any common error code attributes.

## Input Validation and Coercion

When a workflow is started via portable JSON&mdash;whether from another language, a `DBOSClient`, or a direct database insert&mdash;the arguments arrive as plain JSON values.
JSON has a limited type system: numbers are untyped (no distinction between `int`, `long`, `double`, or other language-specific offerings), there is no native date type (dates arrive as strings), and collection types may not match the target language's expectations (e.g., a JSON array becomes a generic `ArrayList` in Java, not a typed list or object array).

Each SDK provides a way to validate these arguments so that the workflow function receives the types it expects.
Note that while workflow argument validation is possible, return values, messages, and events are not automatically coerced, as the expected types are not known at runtime.  These must be validated and coerced manually.

Each SDK's approach is documented in its language-specific reference:

- **[Java — Automatic Coercion](../java/reference/workflows-steps.md#input-validation-and-coercion)**: Java automatically coerces portable JSON arguments to match the workflow method's parameter types (e.g., `Integer` &rarr; `long`, ISO-8601 strings &rarr; `Instant`). No opt-in required.
- **[TypeScript — Input Schema (Zod)](../typescript/reference/workflows-steps.md#input-validation-and-coercion)**: TypeScript workflows can specify an `inputSchema` (compatible with [Zod](https://zod.dev/)) that validates and optionally transforms arguments before the workflow runs.
- **Go — Automatic Coercion**: Go automatically coerces portable JSON arguments to match the workflow function's parameter types using type assertion. No opt-in required.
- **[Python — Argument Validator (Pydantic)](../python/reference/decorators.md#input-validation-and-coercion)**: Python workflows can specify `validate_args=pydantic_args_validator` to validate arguments against the function's type hints using [Pydantic](https://docs.pydantic.dev/).

## Further Reading

- **Serialization strategy reference:**
  - [Python Serialization Strategy](../python/reference/contexts.md#serialization-strategy)
  - [TypeScript Serialization Strategy](../typescript/reference/methods.md#serialization-strategy)
  - [Go Portable Options](../golang/reference/methods.md#portable-serialization-options-and-types)
  - [Java Serialization Strategy](../java/reference/methods.md#serialization-strategy)
- **Custom serialization configuration:**
  - [Python Custom Serialization](../python/reference/contexts.md#custom-serialization)
  - [TypeScript Custom Serialization](../typescript/reference/configuration.md#custom-serialization)
  - [Java Custom Serialization](../java/reference/lifecycle.md#custom-serialization)
- **System tables:** The [`serialization` column](./system-tables.md) in system tables records which format was used for each piece of serialized data.
