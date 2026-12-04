---
title: DBOS Enterprise Extensions
---
**The DBOS Enterprise Extensions** are a set of advanced features that enhance the open-source (MIT license) DBOS Transact library.
They are provided by a separate package licensed under the [DBOS Conductor Software License](https://www.dbos.dev/conductor-license).
Which features you can use depends on your [DBOS plan](https://www.dbos.dev/dbos-pricing).

## Features

The DBOS Enterprise Extensions provide the features below.
See [DBOS pricing](https://www.dbos.dev/dbos-pricing) for the full plan comparison.

| Feature | Description | Plans |
| --- | --- | --- |
| **Conductor access** | Connect to [DBOS Conductor](./conductor/overview.md), the control plane for your durable workflows. | DBOS Pro and up |
| **Workflow retention** | Set a retention policy (configurable through the [DBOS Console](./conductor/retention.md)) for how long to retain workflow data. | DBOS Pro and up |
| **Auto-upgrade** | Automatically move workflows from older application versions to the latest version. | DBOS Pro and up |
| **Suspending workflows** | Suspend workflows during long sleeps or waits for messages, so they use no resources until they wake. | DBOS Pro and up |
| **External storage** | Keep large objects in a separate store such as Amazon S3 and checkpoint only small references to them. | DBOS Pro and up |
| **Workflow archiving** | Export a permanent, queryable copy of your workflow history to Parquet files in object storage such as Amazon S3. | DBOS Pro and up |
| **Sharding** | Horizontally scale DBOS to handle [over 1M workflows or steps per second](https://www.dbos.dev/blog/one-million-workflows) with a sharded Postgres system database. | DBOS Enterprise |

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
</Tabs>

## DBOS Enterprise Extensions Keys

In production, applications using the DBOS Enterprise Extensions should [connect to Conductor](./conductor/overview.md#connecting-to-conductor).
The Conductor key also serves as the DBOS Enterprise Extensions key, so you don't need to configure anything else.
Either key unlocks only the features your organization's plan includes.

During development, you can use the DBOS Enterprise Extensions without connecting to Conductor by setting a key in your DBOS configuration:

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
</Tabs>

:::warning
Use a DBOS Enterprise Extensions key without Conductor only for development.
In production, connect applications using the DBOS Enterprise Extensions to Conductor.
:::

If you [self-host Conductor](./conductor/self-hosting/hosting-conductor.md), DBOS checks entitlements with the Conductor at your configured Conductor URL instead.
