---
sidebar_position: 85
title: Integrating with Kafka
title_meta: Reliable Kafka Message Processing in Go
description: Process Kafka messages in Go with DBOS durable workflows, so redelivered messages don't start duplicate work, and control ordering by topic or partition.
---

:::info
Kafka consumers are part of the [DBOS Enterprise Extensions](../../enterprise-extensions.md) package for Go.
:::

DBOS can run a workflow for each message on one or more Kafka topics.
It durably enqueues a batch of workflows before marking the corresponding offsets for commit.
If a process crashes before Kafka commits the offsets, Kafka can redeliver the messages.
DBOS derives each workflow ID from the topic, partition, consumer group, and offset, so redelivery doesn't start a second workflow for the same message.

## Registering a Consumer

[Install the DBOS Enterprise Extensions](../reference/configuration.md#dbos-transact-enterprise) and configure your DBOS key.
Define a workflow that takes a `kafka.Message` and register it with `dbos.RegisterWorkflow`.
Then call `kafka.RegisterConsumer` before [`dbos.Launch`](../reference/dbos-context.md#launch).

```go
import (
    "encoding/json"

    "github.com/dbos-inc/dbos-transact-golang/dbos"
    "github.com/twmb/franz-go/pkg/kgo"
    "go.dbos.dev/dbos-enterprise-go/kafka"
)

func processOrder(ctx dbos.Context, msg kafka.Message) (string, error) {
    var order struct {
        ID string `json:"id"`
    }
    if err := json.Unmarshal(msg.Value, &order); err != nil {
        return "", err
    }
    // Process the order in durable steps.
    return order.ID, nil
}

func registerConsumer(ctx dbos.Context) error {
    dbos.RegisterWorkflow(ctx, processOrder)
    return kafka.RegisterConsumer(ctx, processOrder, []string{"orders"},
        kafka.WithGroupID("fulfillment"),
        kafka.WithConsumerOpts(kgo.SeedBrokers("localhost:9092")),
        kafka.WithOrdering(kafka.OrderingPartition))
}
```

`kafka.Message` contains the record's `Topic`, `Partition`, `Offset`, `Key`, `Value`, `Headers`, and `Timestamp`.
The key and value are byte slices. The value is `nil` for a tombstone.
DBOS stores the workflow input using the workflow's [registered serialization format](../reference/workflows-steps.md#withworkflowportable).

## Ordering

By default, workflows can run concurrently in any order.
Use `kafka.WithOrdering` to control how DBOS processes messages within a consumer group.

| Option | Behavior |
| --- | --- |
| `kafka.OrderingNone` (default) | Process messages concurrently without ordering guarantees. |
| `kafka.OrderingPartition` | Process messages from each topic partition one at a time in offset order. Different partitions can run in parallel. |
| `kafka.OrderingTopic` | Process messages from a topic one at a time. Kafka offsets define an order only within each partition. |

Ordered consumers use an internal [partitioned queue](./queue-tutorial.md#partitioning-queues).
With `OrderingNone`, pass `kafka.WithQueue("orders_queue")` to use your own unpartitioned queue, for example to limit concurrency.

## Consumer Options

- **Topics.** Pass one or more topic names to `RegisterConsumer`. A topic beginning with `^` is a regular expression.
- **Consumer group.** `kafka.WithGroupID` sets a stable group ID. By default, DBOS derives it from the registered workflow name and topics. Changing the group changes the workflow IDs and can cause old messages to be processed again.
- **Kafka client.** Pass [franz-go](https://pkg.go.dev/github.com/twmb/franz-go/pkg/kgo) options such as seed brokers, TLS, or SASL to `kafka.WithConsumerOpts`. Each consumer can connect to a different cluster. The reset offset defaults to the earliest available offset. DBOS manages subscriptions and commits, so configure groups and topics through DBOS and leave auto-commit enabled.
- **Batch size.** `kafka.WithBatchSize(n)` limits each enqueue batch to `n` messages (default 250). Each workflow still receives one message.
- **Polling interval.** To change how often DBOS polls its internal Kafka queues, call `kafka.Configure(ctx, kafka.WithQueuePollingInterval(100*time.Millisecond))` before launch and check its error. The default is one second and the minimum is one millisecond.

DBOS retries failed batch enqueues. If it can't construct a workflow input for an individual message, it logs the error and skips that record.
Offsets are committed independently of workflow completion. Use [workflow management](./workflow-management.md) to inspect and recover failed workflows.

Kafka consumers are unavailable on a [sharded system database](./sharding.md).
