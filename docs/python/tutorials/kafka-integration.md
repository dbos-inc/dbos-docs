---
sidebar_position: 90
title: Integrating with Kafka
title_meta: Reliable Kafka Message Processing in Python
description: Process Kafka messages in Python with exactly-once semantics by running a DBOS durable workflow per message, with ordering, batching, and consumer groups.
---

In this guide, you'll learn how to use DBOS workflows to process Kafka messages with exactly-once semantics.

First, install [Confluent Kafka](https://docs.confluent.io/kafka-clients/python/current/overview.html) in your application:

```
pip install confluent-kafka
```

Then, define your workflow. It must take in a Kafka message as an input parameter:

```python
from dbos import DBOS, KafkaMessage

@DBOS.workflow()
def test_kafka_workflow(msg: KafkaMessage):
    DBOS.logger.info(f"Message received: {msg.value.decode()}")
```

Then, annotate your function with a [`@DBOS.kafka_consumer`](../reference/decorators#kafka_consumer) decorator specifying which brokers to connect to and which topics to consume from.
Configuration setting details are available from the 
[Confluent Kafka API docs](https://docs.confluent.io/platform/current/clients/confluent-kafka-python/html/index.html#pythonclient-configuration) and the
[official Kafka documentation](https://kafka.apache.org/documentation/#consumerconfigs).
At a minimum, you must specify the [`bootstrap.servers`](https://kafka.apache.org/documentation/#consumerconfigs_bootstrap.servers) configuration setting.
We also recommend setting [`group.id`](https://kafka.apache.org/documentation/#consumerconfigs_group.id); if you omit it, DBOS generates one from the function name and topics and logs a warning.


```python
from dbos import DBOS, KafkaMessage

@DBOS.kafka_consumer(
        config={
            "bootstrap.servers": "localhost:9092",
            "group.id": "dbos-kafka-group",
        },
        topics=["example-topic"],
)
@DBOS.workflow()
def test_kafka_workflow(msg: KafkaMessage):
    DBOS.logger.info(f"Message received: {msg.value.decode()}")

```

Under the hood, DBOS constructs an [idempotency key](../tutorials/workflow-tutorial.md#workflow-ids-and-idempotency) for each Kafka message from its topic, partition, consumer group, and offset and passes it into your workflow.
This combination is guaranteed to be unique for each Kafka cluster.
Thus, even if a message is delivered multiple times (e.g., due to transient network failures or application interruptions), your workflow processes it exactly once.

## In-Order Processing

By default, DBOS processes Kafka messages in parallel.
You can instead process messages in order using the `ordering` parameter of the `@DBOS.kafka_consumer` decorator:

- `ordering="none"` (the default) processes messages in parallel.
- `ordering="partition"` processes messages **serially per topic partition**, preserving Kafka's per-partition delivery order, while processing different partitions in parallel. This preserves ordering while still allowing your consumer to scale across partitions.
- `ordering="topic"` processes messages **serially per topic**. Only one message from the topic is processed at a time: processing of the next message does not begin until the current one is fully processed.

For example, to process each partition's messages in order:

```python
from dbos import DBOS, KafkaMessage

@DBOS.kafka_consumer(
        config=config,
        topics=["example-topic"],
        ordering="partition",
)
@DBOS.workflow()
def process_messages_in_order(msg: KafkaMessage):
    DBOS.logger.info(f"Messages within a partition are processed in order")

```

## Batching and Throughput

DBOS consumes and durably enqueues Kafka messages in batches for higher throughput.
You can tune the maximum batch size with the `batch_size` parameter (default 250):

```python
@DBOS.kafka_consumer(
        config=config,
        topics=["example-topic"],
        batch_size=500,
)
@DBOS.workflow()
def process_messages(msg: KafkaMessage):
    ...
```

For unordered (`ordering="none"`) consumers, you can also name a custom [queue](./queue-tutorial.md) on which to run your consumer workflows, for example to configure concurrency or rate limits:

```python
from dbos import DBOS, KafkaMessage

@DBOS.kafka_consumer(
        config=config,
        topics=["example-topic"],
        queue_name="kafka_processing_queue",
)
@DBOS.workflow()
def process_messages(msg: KafkaMessage):
    ...

DBOS.register_queue("kafka_processing_queue", global_concurrency=10)
```

A custom queue is only supported with `ordering="none"`&mdash;ordered consumers share an internal partitioned queue&mdash;and it must not be a [partitioned queue](./queue-tutorial.md#partitioning-queues).

Consumers that don't name a custom queue run on internal queues shared by the whole process.
Those queues poll the database every second by default; you can tune that interval with the [`kafka_queue_polling_interval_sec`](../reference/configuration.md#kafka-settings) configuration parameter:

```python
DBOS(config={
    "name": "kafka-app",
    "kafka_queue_polling_interval_sec": 0.1,
})
```

Lowering the interval reduces the delay between a message being enqueued and its workflow starting, but requires more frequent database polling.

## Consumer Groups

Each consumer's [`group.id`](https://kafka.apache.org/documentation/#consumerconfigs_group.id) determines how Kafka distributes messages among consumers.
You can run multiple consumers on the same topics, including with ordering, by giving each a distinct `group.id`.
Every consumer group receives its own copy of each message.
Two consumers that share both a `group.id` and a topic would each receive only some of that topic's messages, so DBOS raises an error at startup if it detects this configuration.