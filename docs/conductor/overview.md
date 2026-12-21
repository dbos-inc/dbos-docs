---
sidebar_position: 1
title: DBOS Conductor Overview
description: DBOS Conductor is a control plane for durable workflows that adds automatic recovery across servers, observability dashboards, and workflow management.
---

When operating DBOS durable workflows in production, we strongly recommend connecting your application to Conductor.
Conductor is the control plane for your durable workflows, providing:

- [**High availability**](./distributed-recovery.md): In a distributed environment with many executors running durable workflows, Conductor automatically detects when a workflow is interrupted (for example, if its executor disconnects or crashes) and recovers the workflow to another healthy executor.
- [**Workflow and queue observability**](./workflow-management.md): Conductor provides dashboards of all active and past workflows and all queued tasks as well as real-time workflow visualization, scaling to billions of workflows.
- [**Workflow and queue management**](./workflow-management.md): From the Conductor dashboard, you can pause any workflow execution, start any stopped workflow, or restart any workflow from a specific step. This is useful for rapidly responding to incidents or debugging.
- [**Cross-app communication**](./cross-app-communication.md): Use a DBOS client to *securely* enqueue workflows, retrieve results, exchange messages, and manage workflows in another DBOS application through Conductor without direct access to its database.
- [**Managed Retention Policies**](./retention.md): From the Conductor dashboard, manage how much workflow history each of your applications should retain and for how long to retain it.
- [**Autoscaling and version management**](./autoscaling.md): Conductor computes how many executors each version of your application needs from queue utilization, so autoscalers like KEDA can size a deployment per application version, drain old versions down to zero, and drive rollouts.
- [**MCP server for AI agents**](./mcp.md): The DBOS MCP server gives your coding agents and LLMs tools to inspect, debug, and manage your applications' workflows through Conductor.
- [**Observability Integrations**](./metrics.md): Conductor exposes metrics about your applications' workflows, steps, and executors from a Prometheus-compatible endpoint, so you can monitor your DBOS applications in Datadog, Grafana, or any other tool that understands the OpenMetrics format.
- [**Programmatic access**](./reference/conductor-api.md): Conductor's workflow, queue, and schedule management is available over an OpenAPI-described HTTP API and from the [`dbosctl` command-line client](./reference/dbosctl.md), so you can script incident response and wire Conductor into your own tooling.
- [**The DBOS Enterprise Extensions package**](../enterprise-extensions.md): Conductor gives your applications access to advanced features such as sharding, auto-upgrade, suspending workflows, and external storage.

Your application orchestrates workflows using its own system database, so workflows can continue running if the connection to Conductor is interrupted.
Client requests routed through Conductor require both the client and at least one healthy executor of the target application to be connected to Conductor.
Recovery, observability, and workflow management will automatically resume once connectivity is restored.

<img src={require('@site/static/img/architecture/dbos-conductor-architecture.png').default} alt="DBOS Conductor Architecture" width="750" className="custom-img"/>

## Connecting To Conductor

To connect your application to Conductor, first register your application on the [DBOS Console](https://console.dbos.dev).
**The name you register must match the name you give your application in its configuration.**

<img src={require('@site/static/img/conductor/register-app.png').default} alt="Workflow List" width="800" className="custom-img"/>

Next, generate an API key from the [key settings page](https://console.dbos.dev/settings/apikey).
By default, API keys do not expire, though they may be revoked at any time.

<img src={require('@site/static/img/conductor/conductor-key.png').default} alt="Workflow List" width="400" className="custom-img"/>

Finally, supply that API key to your DBOS application to connect it to Conductor.
This initiates a websocket connection with Conductor:

:::tip
The application name in your DBOS configuration must match the name with which you registered your app in Conductor.
The name also identifies the application's data in its system database; see [sharing a system database](../explanations/sharing-a-system-database.md) for more information.
:::

<Tabs groupId="language" queryString="language">

<TabItem value="python" label="Python">

Connecting to Conductor requires the `dbos-enterprise` package, which you can install as an extra of `dbos`:

```shell
pip install "dbos[enterprise]"
```

Then, set `conductor_key` in your DBOS configuration:

```python
config: DBOSConfig = {
    "name": "my-app-name",
    "application_version": "0.1.0",
    "system_database_url": os.environ.get("DBOS_SYSTEM_DATABASE_URL"),
    "conductor_key": os.environ.get("DBOS_CONDUCTOR_KEY")
}
DBOS(config=config)
```
</TabItem>
<TabItem value="typescript" label="TypeScript">

Connecting to Conductor requires the `@dbos-inc/dbos-enterprise` package, at the same minor version as `@dbos-inc/dbos-sdk`:

```shell
npm install @dbos-inc/dbos-enterprise
```

Then, pass `conductorKey` to `DBOS.launch`:

```typescript
DBOS.setConfig({
    "name": "my-app-name",
    "applicationVersion": "0.1.0",
    "systemDatabaseUrl": process.env.DBOS_SYSTEM_DATABASE_URL,
});
const conductorKey = process.env.DBOS_CONDUCTOR_KEY
await DBOS.launch({conductorKey})
```
</TabItem>

<TabItem value="golang" label="Go">

Connecting to Conductor requires importing `go.dbos.dev/dbos-enterprise-go` (`go get go.dbos.dev/dbos-enterprise-go`, at the same minor version as `github.com/dbos-inc/dbos-transact-golang`).

```go
import _ "go.dbos.dev/dbos-enterprise-go"

conductorKey := os.Getenv("DBOS_CONDUCTOR_KEY")
dbosContext, err := dbos.NewContext(context.Background(), dbos.Config{
    AppName:            "dbos-starter",
    ApplicationVersion: "0.1.0",
    DatabaseURL:        os.Getenv("DBOS_SYSTEM_DATABASE_URL"),
    ConductorAPIKey:    conductorKey,
})
```
</TabItem>

<TabItem value="java" label="Java">

Connecting to Conductor requires the `dev.dbos:transact-enterprise` artifact, at the same version as `dev.dbos:transact`:

<Tabs groupId="build-tool">
<TabItem value="gradle" label="Gradle">
```kotlin
dependencies {
    implementation("dev.dbos:transact:1.4.0")
    implementation("dev.dbos:transact-enterprise:1.4.0")
}
```
</TabItem>
<TabItem value="maven" label="Maven">
```xml
<dependencies>
    <dependency>
        <groupId>dev.dbos</groupId>
        <artifactId>transact</artifactId>
        <version>1.4.0</version>
    </dependency>
    <dependency>
        <groupId>dev.dbos</groupId>
        <artifactId>transact-enterprise</artifactId>
        <version>1.4.0</version>
    </dependency>
</dependencies>
```
</TabItem>
</Tabs>

Then, set the Conductor key in your DBOS configuration:

```java
String conductorKey = System.getenv("DBOS_CONDUCTOR_KEY");

DBOSConfig config = DBOSConfig.defaults("dbos-java-starter")
    .withAppVersion("0.1.0")
    .withDatabaseUrl(System.getenv("DBOS_SYSTEM_JDBC_URL"))
    .withConductorKey(conductorKey);
```

Without `dev.dbos:transact-enterprise` on the class path, `dbos.launch()` throws `IllegalStateException` when a Conductor key is set.
</TabItem>

<TabItem value="rust" label="Rust">

Connecting to Conductor requires the `dbos-enterprise` crate, at exactly the same version as `dbos`:

```toml
[dependencies]
dbos = "0.7"
dbos-enterprise = "0.7"
```

Then, set the Conductor key and register the enterprise crate in your application's configuration.

```rust
let config = dbos::Config {
    conductor_key: Some(std::env::var("DBOS_CONDUCTOR_KEY")?),
    enterprise: Some(dbos_enterprise::enterprise()),
    app_version: Some("0.1.0".to_owned()),
    ..dbos::Config::from_env("my-app-name")
};
let dbos = dbos::DBOS::new(config);
// Register the application's workflows and queues here.
dbos.launch().await?;
```
</TabItem>

</Tabs>

### Connecting a DBOS Client Through Conductor

A DBOS client can reach your application through Conductor using its registered application name and an API key.
See [Cross-App Communication](./cross-app-communication.md#connecting-to-another-application) for setup instructions and examples in Python, TypeScript, Go, and Rust.

## Managing Conductor Applications

You can view all applications registered with Conductor on the DBOS Console:

<img src={require('@site/static/img/conductor/list-apps.png').default} alt="Workflow List" width="800" className="custom-img"/>

On your application's page, you can see all executors (processes) running that application that are currently connected to Conductor.
Executors are identified by a unique ID that they generate and print on startup.
When you restart an executor, it generates a new ID.
You can tag executors with custom metadata (such as region or instance type) using the `conductor_executor_metadata` configuration option (in TypeScript, the `conductorExecutorMetadata` launch option). This metadata is displayed on the dashboard to help you identify executors.

<img src={require('@site/static/img/conductor/app-page.png').default} alt="Workflow List" width="800" className="custom-img"/>

Conductor shows an application as _available_ when at least one of its processes is connected over WebSocket.
Conductor forwards requests to these processes without connecting directly to your application's database.

:::tip
For isolation, you should set up a separate Conductor app for each environment in which you run your DBOS application.
For example, you may want to have separate dev, staging, and prod Conductor apps.
To facilitate this, pass in your application name as an environment variable, for example:

<Tabs groupId="language" queryString="language">
<TabItem value="python" label="Python">

```python
config: DBOSConfig = {
    "name": os.environ.get("DBOS_APPLICATION_NAME"),
    "application_version": "0.1.0",
    "system_database_url": os.environ.get("DBOS_SYSTEM_DATABASE_URL"),
    "conductor_key": os.environ.get("DBOS_CONDUCTOR_KEY")
}
DBOS(config=config)
```
</TabItem>
<TabItem value="typescript" label="TypeScript">

```typescript
DBOS.setConfig({
    "name": process.env.DBOS_APPLICATION_NAME!,
    "applicationVersion": "0.1.0",
    "systemDatabaseUrl": process.env.DBOS_SYSTEM_DATABASE_URL,
});
const conductorKey = process.env.DBOS_CONDUCTOR_KEY
await DBOS.launch({conductorKey})
```
</TabItem>
<TabItem value="golang" label="Go">

```go
import _ "go.dbos.dev/dbos-enterprise-go"

conductorKey := os.Getenv("DBOS_CONDUCTOR_KEY")
dbosContext, err := dbos.NewContext(context.Background(), dbos.Config{
    AppName:            os.Getenv("DBOS_APPLICATION_NAME"),
    ApplicationVersion: "0.1.0",
    DatabaseURL:        os.Getenv("DBOS_SYSTEM_DATABASE_URL"),
    ConductorAPIKey:    conductorKey,
})
```
</TabItem>
<TabItem value="java" label="Java">

```java
String appName = System.getenv("DBOS_APPLICATION_NAME");
String conductorKey = System.getenv("DBOS_CONDUCTOR_KEY");

DBOSConfig config = DBOSConfig.defaults(appName)
    .withAppVersion("0.1.0")
    .withDatabaseUrl(System.getenv("DBOS_SYSTEM_JDBC_URL"))
    .withConductorKey(conductorKey);
```
</TabItem>
<TabItem value="rust" label="Rust">

```rust
let config = dbos::Config {
    conductor_key: Some(std::env::var("DBOS_CONDUCTOR_KEY")?),
    enterprise: Some(dbos_enterprise::enterprise()),
    app_version: Some("0.1.0".to_owned()),
    ..dbos::Config::from_env(std::env::var("DBOS_APPLICATION_NAME")?)
};
```
</TabItem>
</Tabs>
:::

### Metadata-Only Mode

:::info

Metadata-Only mode requires at least a [DBOS Teams](https://www.dbos.dev/dbos-pricing) plan.
:::

If an application handles especially sensitive data, you may consider enabling metadata-only mode for it.
In this mode, only workflow and step metadata (but not data, like workflow or step inputs or outputs) is sent to Conductor.
As a result, workflow data will not be visible from the console.
Note that Conductor does not store application data in any mode.

You can also enable metadata-only mode from your application, so it is enforced by the application process regardless of the setting in the console, by setting `conductor_metadata_only_mode` in your [Python configuration](../python/reference/configuration.md#conductor-settings), `conductorMetadataOnlyMode` in your [TypeScript launch options](../typescript/reference/dbos-class.md#dboslaunch), `ConductorMetadataOnlyMode` in your [Go configuration](../golang/reference/configuration.md#connecting-to-conductor), `withConductorMetadataOnlyMode(true)` in your [Java configuration](../java/reference/lifecycle.md#dbosconfig), or `conductor_metadata_only_mode` in your [Rust configuration](../rust/reference/configuration.md#conductor-settings).

<img src={require('@site/static/img/conductor/metadata.png').default} alt="Workflow List" width="800" className="custom-img"/>
