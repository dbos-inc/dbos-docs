---
sidebar_position: 15
title: Cross-apps communication
---

## Introduction

You can use a DBOS client to interact with another DBOS application through Conductor without direct access to its system database.
For example, when a customer places an order, your storefront can enqueue a `process_order` workflow in your fulfillment service.
The storefront ([authenticated, authorized](./permissions.md) and [audited](./audit-logs.md)) can check the workflow's status, retrieve its result, or cancel it if the customer cancels the order.

To connect, give the client the target application's name and a Conductor API key.
Both the client and the target application open outbound WebSocket connections to Conductor.
Conductor forwards each request to a healthy executor of the target application and relays the response back to the client.
This lets the two applications communicate even if they run in separate private networks or are written in different languages.

Conductor relays workflow inputs, results, and messages exactly as DBOS serializes them, without decoding them.
To ensure Conductor never sees the plaintext, configure both the client and the target application to use a custom serializer that encrypts payloads before sending them and decrypts them on receipt.

<img src="/img/architecture/cross-apps-communication.svg" alt="The storefront's DBOS client and the fulfillment service's executor communicate through Conductor over WebSockets. Only the executor connects to the fulfillment service's system database." width="800" className="custom-img"/>

## Connecting to Another Application

1. [Connect the fulfillment service to Conductor](./overview.md#connecting-to-conductor). In this example, its registered application name is `fulfillment`.
2. In the [DBOS Console](https://console.dbos.dev/settings/apikey), create an API key for the storefront. [Scope the key](./permissions.md#permissions-and-application-scope) to `fulfillment` and grant it both `application.read` and `application.write`. Conductor checks both permissions when the client connects.
3. In the storefront, create a DBOS client with the key and the application name `fulfillment`. See the connection and enqueue examples for [Python](../python/reference/client.md#connecting-through-conductor), [TypeScript](../typescript/reference/client.md#connecting-through-conductor), [Go](../golang/reference/dbos-context.md#connecting-through-conductor), and [Rust](../rust/reference/client.md#connecting-through-conductor).

If the two applications use different languages, use [portable JSON](../explanations/portable-workflows.md#using-portable-serialization) for workflow inputs and results, messages, and events.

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
