---
title: DBOS Enterprise Extensions
description: DBOS Enterprise Extensions add features such as workflow suspension, sharding, archiving, and external storage to the open-source DBOS Transact library.
---
DBOS Enterprise Extensions add advanced durable execution features to the open-source (MIT-licensed) DBOS Transact library.
They are distributed as a separate package under the [DBOS Conductor and Enterprise Extensions Software License](https://www.dbos.dev/conductor-license).

## Features

:::info Feature Availability by Plan
All features in DBOS Enterprise Extensions are included in every paid [DBOS plan](https://www.dbos.dev/dbos-pricing), except sharding, which requires the DBOS Enterprise plan.
:::

The DBOS Enterprise Extensions provide the features below.

| Feature | Description | Available in |
| --- | --- | --- |
| **Conductor access** | Connect to [DBOS Conductor](./conductor/overview.md), the control plane for your durable workflows. | [Python](/conductor/overview?language=python#connecting-to-conductor), [TypeScript](/conductor/overview?language=typescript#connecting-to-conductor), [Go](/conductor/overview?language=golang#connecting-to-conductor), [Java](/conductor/overview?language=java#connecting-to-conductor), [Rust](/conductor/overview?language=rust#connecting-to-conductor) |
| **Conductor client** | Connect a [DBOS Client](./python/reference/client.md) to your application through Conductor instead of its system database. | [Python](./python/reference/client.md#connecting-through-conductor), [TypeScript](./typescript/reference/client.md#connecting-through-conductor), [Go](./golang/reference/dbos-context.md#connecting-through-conductor), [Rust](./rust/reference/client.md#connecting-through-conductor) |
| **Workflow retention** | Set a retention policy for how long to retain workflow data. | Python, TypeScript, Go, Java, Rust (set in the [DBOS Console](./conductor/retention.md)) |
| **Auto-upgrade** | Automatically move workflows from older application versions to the latest version. | [Python](./python/tutorials/upgrading-workflows.md#auto-upgrading-workflows), [TypeScript](./typescript/tutorials/upgrading-workflows.md#auto-upgrading-workflows), [Go](./golang/tutorials/upgrading-workflows.md#auto-upgrading-workflows), [Rust](./rust/tutorials/upgrading-workflows.md#auto-upgrading-workflows) |
| **Suspending workflows** | Suspend workflows during long sleeps or waits for messages, so they use no resources until they wake. | [Python](./python/tutorials/workflow-tutorial.md#suspending-workflows), [TypeScript](./typescript/tutorials/workflow-tutorial.md#suspending-workflows), [Go](./golang/tutorials/workflow-tutorial.md#suspending-workflows), [Java](./java/tutorials/workflow-tutorial.md#suspending-workflows), [Rust](./rust/tutorials/workflow-tutorial.md#suspending-workflows) |
| **External storage** | Keep large objects in a separate store such as Amazon S3 and checkpoint only small references to them. | [Python](./python/tutorials/external-storage.md), [TypeScript](./typescript/tutorials/external-storage.md), [Go](./golang/tutorials/external-storage.md), [Rust](./rust/tutorials/external-storage.md) |
| **Kafka consumers** | Run a durable workflow for each Kafka message, optionally in order by partition or topic. | [Go](./golang/tutorials/kafka-integration.md) |
| **Workflow archiving** | Export a permanent, queryable copy of your workflow history to Parquet files in object storage such as Amazon S3. | [Python](./python/tutorials/workflow-archiving.md), [TypeScript](./typescript/tutorials/workflow-archiving.md) |
| **Sharding** | Horizontally scale DBOS to handle [over 1M workflows or steps per second](https://www.dbos.dev/blog/one-million-workflows) with a sharded Postgres system database. | [Python](./python/tutorials/sharding.md), [TypeScript](./typescript/tutorials/sharding.md), [Go](./golang/tutorials/sharding.md) |

## Installation

The DBOS Enterprise Extensions are distributed as a package alongside DBOS Transact:

<Tabs groupId="language" queryString="language">

<TabItem value="python" label="Python">

Install the `dbos-enterprise` package as an extra of `dbos`:

```shell
pip install "dbos[enterprise]"
```

</TabItem>
<TabItem value="typescript" label="TypeScript">

Install the `@dbos-inc/dbos-enterprise` package, at the same minor version as `@dbos-inc/dbos-sdk`:

```shell
npm install @dbos-inc/dbos-enterprise
```

</TabItem>
<TabItem value="golang" label="Go">

Add the `go.dbos.dev/dbos-enterprise-go` module, at the same minor version as `github.com/dbos-inc/dbos-transact-golang`, and import it once, anywhere in your program:

```shell
go get go.dbos.dev/dbos-enterprise-go
```

```go
import _ "go.dbos.dev/dbos-enterprise-go"
```

</TabItem>
<TabItem value="java" label="Java">

Add the `dev.dbos:transact-enterprise` artifact, at exactly the same version as `dev.dbos:transact`.
DBOS loads it automatically; no code change is needed.
In Java, the DBOS Enterprise Extensions package provides the connection to Conductor and, from version 1.4, suspending workflows.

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

</TabItem>
<TabItem value="rust" label="Rust">

Add the `dbos-enterprise` crate, at exactly the same version as `dbos`, and register it in your DBOS configuration:

```toml
[dependencies]
dbos = "0.7"
dbos-enterprise = "0.7"
```

```rust
let config = dbos::Config {
    enterprise: Some(dbos_enterprise::enterprise()),
    ..dbos::Config::from_env("my-app-name")
};
```

Upgrade the two crates together: if their versions differ, your application doesn't build.
If it runs on smol or async-global-executor, enable the same [runtime feature](./rust/reference/features.md#dbos-enterprise) on both.

</TabItem>
</Tabs>

## Testing Without a DBOS Conductor Connection

Your [DBOS Conductor API key](./conductor/permissions.md#api-keys) also unlocks the features in DBOS Enterprise Extensions included in your plan.
In production, no additional key configuration is needed.

For development and testing, you can use DBOS Enterprise Extensions without connecting to DBOS Conductor.
This is useful when running local tests without external dependencies or in CI environments with restricted network access.

Simply set your DBOS Conductor API key directly in your DBOS configuration:

<Tabs groupId="language" queryString="language">

<TabItem value="python" label="Python">

```python
config: DBOSConfig = {
    "name": "my-app-name",
    "system_database_url": os.environ.get("DBOS_SYSTEM_DATABASE_URL"),
    "transact_enterprise_key": os.environ.get("DBOS_TRANSACT_ENTERPRISE_KEY"),
}
DBOS(config=config)
```

</TabItem>
<TabItem value="typescript" label="TypeScript">

```typescript
DBOS.setConfig({
  name: "my-app-name",
  systemDatabaseUrl: process.env.DBOS_SYSTEM_DATABASE_URL,
  transactEnterpriseKey: process.env.DBOS_TRANSACT_ENTERPRISE_KEY,
});
await DBOS.launch();
```

</TabItem>
<TabItem value="golang" label="Go">

```go
dbosContext, err := dbos.NewContext(context.Background(), dbos.Config{
    AppName:               "my-app-name",
    DatabaseURL:           os.Getenv("DBOS_SYSTEM_DATABASE_URL"),
    TransactEnterpriseKey: os.Getenv("DBOS_TRANSACT_ENTERPRISE_KEY"),
})
```

</TabItem>
<TabItem value="java" label="Java">

```java
DBOSConfig config = DBOSConfig.defaults("my-app-name")
    .withDatabaseUrl(System.getenv("DBOS_SYSTEM_JDBC_URL"))
    .withTransactEnterpriseKey(System.getenv("DBOS_TRANSACT_ENTERPRISE_KEY"));
```

With the Spring Boot starter, set the `dbos.transact-enterprise-key` property.
DBOS Java checks entitlements from version 1.4 on.

</TabItem>
<TabItem value="rust" label="Rust">

```rust
let config = dbos::Config {
    enterprise: Some(dbos_enterprise::enterprise()),
    transact_enterprise_key: Some(std::env::var("DBOS_TRANSACT_ENTERPRISE_KEY")?),
    app_version: Some("0.1.0".to_owned()),
    ..dbos::Config::from_env("my-app-name")
};
```

</TabItem>
</Tabs>

If you [self-host DBOS Conductor](./conductor/self-hosting/hosting-conductor.md#connecting-applications), also configure your Conductor URL so that feature entitlements are verified by your own DBOS Conductor instance.

:::warning
You can use DBOS Enterprise Extensions without DBOS Conductor for development and testing.
For production use, the [Software License](https://www.dbos.dev/conductor-license) requires applications to [connect to DBOS Conductor](./conductor/overview.md#connecting-to-conductor).
:::
