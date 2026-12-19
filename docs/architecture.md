---
description: Learn how DBOS checkpoints workflow progress in Postgres, recovers interrupted executions, and scales with your database.
hide_table_of_contents: false
title: DBOS Architecture
pagination_next: null
---

DBOS provides a high-performance, easy-to-use library for durable workflows built on top of Postgres.

You use DBOS by installing the open-source library into your application and annotating workflows and steps.
While your application runs, DBOS checkpoints those workflows and steps to a Postgres database.
When failures occur, whether from crashes, interruptions, or restarts, DBOS uses those checkpoints to recover each of your workflows from the last completed step.

Architecturally, an application built with DBOS looks like the below diagram.
The open-source DBOS library uses Postgres to orchestrate durable workflows and queues.
There's no separate orchestration server and no infrastructure required besides Postgres.
The open-source library is production-ready on its own.
DBOS also offers [operational tooling and advanced features](#operational-tooling-and-advanced-features):
the DBOS Enterprise Extensions add advanced durable execution features for scalability and resource efficiency, and DBOS Conductor, a "control plane" for your durable workflows, coordinates workflow recovery to guarantee high availability and provides operational tooling such as an admin UI and dashboard, observability integrations, and managed workflow retention policies.

<img src={require('@site/static/img/architecture/dbos-architecture.png').default} alt="DBOS Architecture" width="750" className="custom-img"/>

To learn more about how to add DBOS to your application, check out the language-specific integration guides ([Python](./python/integrating-dbos.md), [TypeScript](./typescript/integrating-dbos.md), [Go](./golang/integrating-dbos.md), [Java](./java/integrating-dbos.md), [Rust](./rust/integrating-dbos.md)).


## Using DBOS in a Distributed Setting

You can create a distributed DBOS application by launching multiple server processes (sometimes called "workers" or "executors") on a variety of platforms, such as a Kubernetes cluster, a fleet of EC2 instances, or a serverless platform like Google Cloud Run.
Within an application, each server must connect to the same Postgres database, called the system database. 
This database stores all workflow checkpoints, step outputs, and schedule and queue state.
To distribute work across many servers in a cluster, you should use [durable queues](#durable-queues).
Distributed applications should also connect to [DBOS Conductor](#operational-tooling-and-advanced-features), the control plane for cluster-wide observability and management.
For example, if one of your workers crashes or fails, Conductor detects the failure and automatically recovers its workflows to a compatible live worker.

When using DBOS in a distributed setting, you often want to implement durable workflows in one service, but manage them from another service.
For example, you may want your API server to enqueue and monitor durable jobs on your data processing service.
You can use the DBOS Client ([Python](./python/reference/client.md), [TypeScript](./typescript/reference/client.md), [Go](./golang/reference/dbos-context.md#newclient), [Java](./java/reference/client.md), [Rust](./rust/reference/client.md)) to programmatically interact with your application from external code.
Your API server can use the client to enqueue a job, monitor its status, and retrieve its result.
The client can connect directly to the data processing service's system database, as shown below, or [through Conductor](./conductor/cross-app-communication.md) using the service's application name and an API key.

<img src={require('@site/static/img/architecture/api-worker.png').default} alt="DBOS Architecture" width="750" className="custom-img"/>

You may also have multiple applications or services that need durable workflows.
For example, you might have a service that runs business workflows, a service that handles data ingestion, and a service that runs an AI agent.
You can separately add DBOS to each of these applications.
Each application must have a unique name.
You can give each application its own system database (this doesn't require multiple Postgres servers: a single physical Postgres server can host multiple logical system databases), or multiple applications can [share a single system database](./explanations/sharing-a-system-database.md).
Applications sharing a system database are isolated from one another, each running only its own workflows, queues, and schedules, but can interoperate: for example, one application can enqueue another's workflows and wait for their results.

Within an application, all servers must use the same programming language. However, cross-language interaction is possible via the DBOS Client, or by sharing a system database between applications in different languages. For example, a TypeScript application can enqueue workflows onto a separate Python application, monitor their progress, and gather results.
Cross-language operations are documented [here](./explanations/portable-workflows.md).

## How DBOS Scales

You can easily scale a DBOS application by adding more servers to it, so the scalability of DBOS is fundamentally determined by the database it is connected to.
The only overhead DBOS adds is database writes: one database write per step (to checkpoint the step's outcome) plus two additional database writes per workflow (one at the beginning to checkpoint workflow inputs, one at the end to checkpoint the workflow outcome).

As a rule of thumb, each Postgres vCPU can process about 1,000 workflows or steps per second.
In [benchmarks](https://www.dbos.dev/blog/one-million-workflows), a DBOS application using a single 16-vCPU Postgres server can sustain a throughput of 20K workflows or steps per second.
Scaling beyond that is possible by [sharding](./python/tutorials/sharding.md) workflows across multiple Postgres databases, which scales linearly to over 1M workflows or steps per second.

It is worth noting that since DBOS checkpoints workflow inputs and outputs and step outputs, the sizes of its writes are determined by the sizes of your inputs and outputs.
If your steps return small objects, the write sizes are negligible, but if they return large files, the write sizes are large.
Thus, we recommend keeping large objects such as files out of workflow and step inputs and outputs.
Instead, use external storage ([Python](./python/tutorials/external-storage.md), [TypeScript](./typescript/tutorials/external-storage.md), [Go](./golang/tutorials/external-storage.md), [Rust](./rust/tutorials/external-storage.md)) to keep them in a separate store such as Amazon S3 and checkpoint only a small reference to each one.

## How Workflow Recovery Works

DBOS achieves fault tolerance by checkpointing workflows and steps.
Every workflow input and step output is durably stored in the system database.
When workflow execution fails, whether from crashes, network issues, or server restarts, DBOS leverages these checkpoints to recover workflows from their last completed step.

Workflow recovery occurs in three steps:

1. First, DBOS detects interrupted workflows.
In single-node deployments, this happens automatically at startup when DBOS scans for incomplete (PENDING) workflows.
In a distributed deployment, some coordination is required, either automatically through services like [DBOS Conductor](#operational-tooling-and-advanced-features) or [manually](./production/workflow-recovery.md).

2. Next, DBOS restarts each interrupted workflow by calling it with its checkpointed inputs.
As the workflow re-executes, it checks before each step if that step's output is checkpointed in Postgres.
If there is a checkpoint, the step returns the checkpointed output instead of executing.

3. Eventually, the recovered workflow reaches a step with **no checkpoint**.
This marks the point where the original execution failed.
The recovered workflow executes that step normally and proceeds from there, thus **resuming from the last completed step.**

For DBOS to be able to safely recover a workflow, your code must satisfy two requirements:

1. The workflow function must be **deterministic**: if executed multiple times, with the same arguments and step return values, the workflow should invoke the same steps with the same inputs in the same order. If you need to perform any non-deterministic operation like accessing the database, calling a third-party API, generating a random number, or getting the local time, you should do it in a step instead of directly in the workflow function.

2. Steps should be **idempotent**, meaning it should be safe to retry them multiple times.
If a workflow fails while executing a step, it retries the step during recovery.
However, once a step completes and is checkpointed, it is never re-executed.

## Upgrading Workflow Code

One challenge you may encounter when operating long-running durable workflows in production is **how to deploy breaking changes without disrupting in-progress workflows.**
A breaking change to a workflow is any change in what steps run or the order in which steps run.
The issue is that if a breaking change was made to a workflow, the checkpoints created by a workflow that started on the previous version of the code may not match the steps called by the workflow in the new version of the code, which makes the workflow difficult to recover.

DBOS supports two strategies for safely upgrading workflow code: **patching** and **versioning**.
When using patching, you add DBOS patch statements to your code to make a breaking change in a conditional so old workflows can safely recover.
When using versioning, DBOS versions applications and workflows so workflows only recover to processes running compatible code.
Learn more about both strategies in the workflow upgrade tutorial ([Python](./python/tutorials/upgrading-workflows.md), [TypeScript](./typescript/tutorials/upgrading-workflows.md), [Go](./golang/tutorials/upgrading-workflows.md), [Java](./java/tutorials/upgrading-workflows.md), [Rust](./rust/tutorials/upgrading-workflows.md)).

## Durable Queues

One powerful feature of DBOS is that you can **enqueue** workflows for distributed execution with flow control.
You can enqueue a workflow from within your DBOS application using the DBOS library or from another application using a DBOS Client ([Python](./python/reference/client.md), [TypeScript](./typescript/reference/client.md), [Go](./golang/reference/dbos-context.md#newclient), [Java](./java/reference/client.md), [Rust](./rust/reference/client.md)).

An enqueued workflow may be dequeued and executed by your application's servers.
All processes running DBOS periodically poll queues to find and execute new work.
You can configure which processes listen to which queues.

<img src={require('@site/static/img/architecture/dbos-queues.png').default} alt="DBOS Queues" width="750" className="custom-img"/>

To help you operate at scale, DBOS queues provide **flow control**.
You can customize the rate and concurrency at which workflows are dequeued and executed.
For example, you can set a **worker concurrency** for each of your queues on each of your servers, limiting how many workflows from that queue may execute concurrently on that server.
For more information on queues, see the docs ([Python](./python/tutorials/queue-tutorial.md), [TypeScript](./typescript/tutorials/queue-tutorial.md), [Go](./golang/tutorials/queue-tutorial.md), [Java](./java/tutorials/queue-tutorial.md), [Rust](./rust/tutorials/queue-tutorial.md)).

## Operational Tooling and Advanced Features

The open-source DBOS library is production-ready: it executes and recovers durable workflows on its own, with no other infrastructure besides Postgres.
Alongside it, DBOS offers two products for operating durable workflows at scale: the DBOS Enterprise Extensions and DBOS Conductor.
See [DBOS pricing](https://www.dbos.dev/dbos-pricing) for feature availability by plan.

### DBOS Enterprise Extensions

The [DBOS Enterprise Extensions](./enterprise-extensions.md) are a package that adds advanced durable execution features to the open-source DBOS library:

- **Sharding** ([**Python**](./python/tutorials/sharding.md), [**TypeScript**](./typescript/tutorials/sharding.md), [**Go**](./golang/tutorials/sharding.md)): Horizontally scale DBOS to handle [over 1M workflows or steps per second](https://www.dbos.dev/blog/one-million-workflows) with a sharded Postgres system database. Requires a DBOS Enterprise plan.
- **Auto-upgrade** ([**Python**](./python/tutorials/upgrading-workflows.md#auto-upgrading-workflows), [**TypeScript**](./typescript/tutorials/upgrading-workflows.md#auto-upgrading-workflows), [**Go**](./golang/tutorials/upgrading-workflows.md#auto-upgrading-workflows), [**Rust**](./rust/tutorials/upgrading-workflows.md#auto-upgrading-workflows)): Automatically move workflows from older application versions to the latest version.
- **Suspending workflows** ([**Python**](./python/tutorials/workflow-tutorial.md#suspending-workflows), [**TypeScript**](./typescript/tutorials/workflow-tutorial.md#suspending-workflows), [**Go**](./golang/tutorials/workflow-tutorial.md#suspending-workflows), [**Java**](./java/tutorials/workflow-tutorial.md#suspending-workflows), [**Rust**](./rust/tutorials/workflow-tutorial.md#suspending-workflows)): Suspend workflows during long sleeps or waits for messages, so they use no resources until they wake.
- **External storage** ([**Python**](./python/tutorials/external-storage.md), [**TypeScript**](./typescript/tutorials/external-storage.md), [**Go**](./golang/tutorials/external-storage.md), [**Rust**](./rust/tutorials/external-storage.md)): Keep large objects in a separate store such as Amazon S3 and checkpoint only small references to them.
- **Kafka consumers** ([**Go**](./golang/tutorials/kafka-integration.md)) run a durable workflow for each Kafka message.
- **Workflow archiving** ([**Python**](./python/tutorials/workflow-archiving.md), [**TypeScript**](./typescript/tutorials/workflow-archiving.md)): Export a permanent, queryable copy of your workflow history to Parquet files in object storage such as Amazon S3.

Applications using the DBOS Enterprise Extensions in production connect to Conductor, whose API key also entitles them to the features their plan includes.

### DBOS Conductor

[Conductor](./conductor/overview.md) is the control plane for your durable workflows, providing:

- [**High availability**](./production/workflow-recovery.md): In a distributed environment with many executors running durable workflows, Conductor automatically detects when the execution of a durable workflow is interrupted (for example, if its executor is restarted, interrupted, or crashes) and recovers the workflow to another healthy executor.
- [**Workflow and queue observability**](./conductor/workflow-management.md): Conductor provides dashboards of all active and past workflows and all queued tasks as well as real-time workflow visualization, scaling to billions of workflows.
- [**Workflow and queue management**](./conductor/workflow-management.md): From the Conductor dashboard, you can pause any workflow execution, start any stopped or enqueued workflow, or restart any workflow from a specific step. This is useful for rapidly responding to incidents or debugging.
- [**Cross-app communication**](./conductor/cross-app-communication.md): Use a DBOS client to *securely* enqueue workflows, retrieve results, exchange messages, and manage workflows in another DBOS application through Conductor without direct access to its database.
- [**Managed Retention Policies**](./conductor/retention.md): From the Conductor dashboard, manage how much workflow history each of your applications should retain and for how long to retain it.
- [**Autoscaling and version management**](./conductor/autoscaling.md): Conductor computes how many executors each version of your application needs from queue utilization, so autoscalers like KEDA can size a deployment per application version, drain old versions down to zero, and drive rollouts.
- [**MCP server for AI agents**](./conductor/mcp.md): The DBOS MCP server gives your coding agents and LLMs tools to inspect, debug, and manage your applications' workflows through Conductor.
- [**Observability Integrations**](./conductor/metrics.md): Conductor exposes metrics about your applications' workflows, steps, and executors from a Prometheus-compatible endpoint, so you can monitor your DBOS applications in Datadog, Grafana, or any other tool that understands the OpenMetrics format.

### Architecture

Architecturally, a DBOS deployment with the Enterprise Extensions and Conductor looks like this.
The DBOS Enterprise Extensions run inside your application processes, alongside the open-source DBOS library.
Workflow state stays in your Postgres database, and large objects and workflow archives can optionally go to your own external storage, such as Amazon S3.
Each application process also connects to Conductor:

<img src={require('@site/static/img/architecture/dbos-conductor-architecture.png').default} alt="DBOS production architecture: application processes running the DBOS library and Enterprise Extensions, connected to Postgres, optional external storage, and DBOS Conductor" width="750" className="custom-img"/>

Each of your application servers opens a secure websocket connection to Conductor.
All of Conductor's capabilities are powered by these websocket connections.
When you open a Conductor dashboard in your browser, your request is sent over websocket to one of your application servers, which serves the request (for example, retrieving a list of recent workflows) and sends the result back through the websocket.
If one of your application servers fails, Conductor detects the failure through the closed websocket connection and, after a grace period, directs another server to recover its workflows.
This architecture has two useful implications:

1. Conductor is **secure** and **privacy-preserving**. It does not have access to your database or external storage, nor does it need direct access to your application servers. Instead, your servers open outbound websocket connections to it and communicate exclusively through its websocket protocol.
2. **Your application orchestrates its own workflows.** If it loses its connection to Conductor, it can continue executing workflows using its system database. Client requests routed through Conductor require a live connection to a healthy executor. Distributed recovery resumes when connectivity returns.

For more information, see the [DBOS Enterprise Extensions](./enterprise-extensions.md) and [Conductor](./conductor/overview.md) docs.
