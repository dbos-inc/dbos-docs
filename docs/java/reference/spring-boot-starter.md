---
sidebar_position: 60
title: Spring Boot Starter
description: Reference for the DBOS Spring Boot starter, covering its auto-configured beans, configuration properties, and @TransactionalStep.
toc_max_heading_level: 3
---

The `transact-spring-boot-starter` provides Spring Boot auto-configuration for DBOS Transact.

:::danger
DBOS requires a PostgreSQL database. If a non-PostgreSQL `DataSource` is provided or auto-detected, startup will throw an `IllegalStateException`.
:::

## Auto-Configured Beans

| Bean | Description |
|------|-------------|
| `DBOSConfig` | Built from `dbos.*` properties. Declare your own to replace it; use `DBOSConfigCustomizer` to extend it. |
| `DBOS` | The main DBOS instance, injected from `DBOSConfig`. |
| `DBOSLifecycle` | `SmartLifecycle` that calls `dbos.launch()` on context start and `dbos.shutdown()` on context stop. Uses `DEFAULT_PHASE` (`Integer.MAX_VALUE`), so DBOS starts last (after all other beans) and stops first. |
| `DBOSAspect` | AOP aspect that intercepts `@Workflow` and `@Step` calls on Spring-managed beans. |
| `DBOSWorkflowRegistrar` | Scans all singleton beans after initialization and registers those with `@Workflow` methods. |

All beans are `@ConditionalOnMissingBean` — declare your own to replace any of them.

## Configuration Properties

All properties are in the `dbos.*` namespace.

### Application

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `dbos.application.name` | `String` | — | Application name. Falls back to `spring.application.name`. One of the two must be set. |
| `dbos.application.version` | `String` | — | Application version string used for version management. |

### Datasource

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `dbos.datasource.url` | `String` | — | JDBC URL for the DBOS system database. If unset, DBOS uses the application's primary `DataSource` bean. |
| `dbos.datasource.username` | `String` | — | Database username. |
| `dbos.datasource.password` | `String` | — | Database password. |
| `dbos.datasource.schema` | `String` | `dbos` | Schema for DBOS system tables. |
| `dbos.datasource.migrate` | `boolean` | `true` | Whether to run database migrations on startup. |

When `dbos.datasource.url` is unset, the starter passes the application's `DataSource` bean to DBOS with [`withDataSource`](./lifecycle.md#dbosconfig), so DBOS doesn't create a pool of its own and doesn't apply its 1-minute [system database idle-transaction timeout](./lifecycle.md#dbosconfig).
To keep a stalled session from holding a workflow's row lock, set `idle_in_transaction_session_timeout` on that pool yourself, for example with `spring.datasource.hikari.connection-init-sql=SET idle_in_transaction_session_timeout = '1min'`.
This also applies to your application's own transactions on that pool.

### DBOS Conductor

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `dbos.conductor.key` | `String` | — | DBOS Conductor API key. |
| `dbos.conductor.domain` | `String` | — | DBOS Conductor domain. |
| `dbos.conductor.metadata-only-mode` | `boolean` | `false` | Send Conductor only workflow metadata, never workflow data. See [`withConductorMetadataOnlyMode`](./lifecycle.md#dbosconfig). |
| `dbos.transact-enterprise-key` | `String` | — | A [DBOS Enterprise Extensions](../../enterprise-extensions.md) key, for development without Conductor. See [`withTransactEnterpriseKey`](./lifecycle.md#dbosconfig). |

Connecting to Conductor requires the `dev.dbos:transact-enterprise` artifact, at the same version as `dev.dbos:transact-spring-boot-starter`. See [Connecting to Conductor](../../conductor/overview.md#connecting-to-conductor).

An empty value, such as `${DBOS_CONDUCTOR_KEY:}` with the variable unset, means unset.
There is no property for [suspend mode](../tutorials/workflow-tutorial.md#suspending-workflows); turn it on with `config.withSuspendMode(true)` in a [`DBOSConfigCustomizer`](#dbosconfigcustomizer).

### Admin Server

:::warning
`dbos.admin-server.*` properties are deprecated since 0.9 and will be removed before 1.0. Use [DBOS Conductor](../../conductor/overview.md) instead.
:::

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `dbos.admin-server.enabled` | `boolean` | `false` | Whether to enable the admin HTTP server. |
| `dbos.admin-server.port` | `int` | `3001` | Port for the admin HTTP server. |

### Other

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `dbos.executor-id` | `String` | — | Unique executor ID for this instance. |
| `dbos.enable-patching` | `boolean` | `false` | Enable [workflow patching](./methods.md#patch). |
| `dbos.listen-queues` | `List<String>` | `[]` | Queues this executor should dequeue from. |
| `dbos.scheduler-polling-interval` | `Duration` | — | Override the default scheduler polling interval of 30 seconds. Must be at least 1 millisecond; see [`withSchedulerPollingInterval`](./lifecycle.md#dbosconfig). |
| `dbos.use-listen-notify` | `boolean` | `true` | Whether to use PostgreSQL `LISTEN`/`NOTIFY` for real-time event delivery. Automatically set to `false` when CockroachDB is detected. |

## DBOSConfigCustomizer

```java
@FunctionalInterface
public interface DBOSConfigCustomizer {
    DBOSConfig customize(DBOSConfig config);
}
```

Declare one or more `DBOSConfigCustomizer` beans to modify the auto-configured `DBOSConfig` without replacing it. Customizers run in `@Order` / `Ordered` sequence after the base config is assembled from `dbos.*` properties.

```java
@Bean
@Order(1)
public DBOSConfigCustomizer myCustomizer() {
    return config -> config.withAdminServer(true).withAdminServerPort(8081);
}
```

## DBOSWorkflowRegistrar

Implements `SmartInitializingSingleton`. After all singletons are created, it scans every bean for methods annotated with `@Workflow` or `@Step`. Beans containing `@Workflow` methods are registered with DBOS for durable execution and recovery. `@Step` methods are not registered directly — they are intercepted at runtime by `DBOSAspect`.

**Requirements:**
- Beans with `@Workflow` or `@Step` methods must be **singletons**. Prototype-scoped beans throw `IllegalStateException`.
- DBOS registers the raw (unwrapped) bean target. Calls made via `this` inside a workflow body bypass the Spring proxy and are not intercepted by `DBOSAspect`. Use a self-injected proxy instead (see [Spring Boot Integration tutorial](../tutorials/spring-boot-integration.md#defining-workflows-and-steps))

**Multiple beans of the same class:**

| Situation | Instance name |
|-----------|---------------|
| Only one bean of the class | null string (default) |
| Multiple beans — the `@Primary` one | null string (default) |
| Multiple beans — non-primary | Spring bean name |

## @TransactionalStep

Module: `dev.dbos:transact-spring-txstep-starter` (separate from `transact-spring-boot-starter`).
Package: `dev.dbos.transact.spring.txstep`.

```java
public @interface TransactionalStep {
  String name() default "";
  Isolation isolationLevel() default Isolation.DEFAULT;
}
```

Marks a Spring-managed method as a step factory step.

The behaviour depends on calling context:

| Context | Behaviour |
|---------|-----------|
| Inside a `@Workflow`, not inside a step | Full step factory behaviour: runs in a `REQUIRES_NEW` transaction, output written to `tx_step_outputs` atomically with user database work. On workflow retry the recorded output is replayed without re-executing the method body. |
| Outside a workflow, or inside any step (including another `@TransactionalStep`) | Behaves like `@Transactional`: runs with `PROPAGATION_REQUIRED` (joins an existing transaction or starts a new one), no DBOS checkpoint recorded. |

The annotated method must be called through a Spring proxy — calls via `this` bypass the aspect.

The step automatically retries on PostgreSQL serialization failures (SQL state `40001`) and deadlocks (`40P01`) when called from within a workflow.

**Parameters:**
- **name**: Stable name for this step within the workflow. Defaults to the method name.
- **isolationLevel**: Transaction isolation level for this step. Uses `org.springframework.transaction.annotation.Isolation`. Defaults to `Isolation.DEFAULT`, which leaves the datasource/connection-pool default unchanged. Example: `@TransactionalStep(isolationLevel = Isolation.SERIALIZABLE)`.

**Supported stacks**: Spring JDBC / `JdbcTemplate`, JDBI (`jdbi3-spring`), jOOQ (`spring-boot-starter-jooq`), JPA / Hibernate.

### Installation

```kotlin title="build.gradle.kts"
implementation("dev.dbos:transact-spring-boot-starter:<version>")
implementation("dev.dbos:transact-spring-txstep-starter:<version>")
```

```xml title="pom.xml"
<dependency>
  <groupId>dev.dbos</groupId>
  <artifactId>transact-spring-boot-starter</artifactId>
  <version>VERSION</version>
</dependency>
<dependency>
  <groupId>dev.dbos</groupId>
  <artifactId>transact-spring-txstep-starter</artifactId>
  <version>VERSION</version>
</dependency>
```

### Auto-Configured Beans

| Bean | Description |
|------|-------------|
| `TransactionalStepAspect` | AOP aspect that intercepts `@TransactionalStep` calls and delegates to `TransactionalStepFactory`. |
| `TransactionalStepFactory` | Manages step lifecycle: idempotency check, transaction, and output recording. |
| `TransactionalStepRegistrar` | Scans the Spring context post-startup and calls `factory.initialize()` (creates `tx_step_outputs`) only when annotated methods are found — no DB contact for apps that don't use the annotation. |

All beans are `@ConditionalOnMissingBean`.

### Configuration

| Property | Default | Description |
|----------|---------|-------------|
| `dbos.txstep.schema` | DBOS system schema | PostgreSQL schema for the `tx_step_outputs` table |

### How it works

1. `TransactionalStepAspect` intercepts every `@TransactionalStep` call and delegates to `TransactionalStepFactory`.
2. The factory calls `DBOS.runStep()`, which checks `tx_step_outputs` for a prior result. If one exists, it is returned immediately (idempotent replay).
3. Otherwise, a `REQUIRES_NEW` Spring transaction is started. The method body runs, and the result is written to `tx_step_outputs` using `DataSourceUtils.getConnection()` — the same connection the transaction holds.
4. The transaction commits, making the user's write and the step output record atomic. If the method throws, the transaction rolls back and the error is recorded separately so retries can replay it.

See the [Step Factory tutorial](../tutorials/step-factory-tutorial.md#transactionalstep) for per-stack examples (JDBC, JDBI, jOOQ, JPA).

## DBOSAspect

An `@Aspect` that intercepts:

- **`@Workflow` methods** — routes the call through `dbos.integration().runWorkflow(...)` for durable execution and recovery.
- **`@Step` methods** — delegates to `dbos.runStep(...)` when called inside a workflow context; executes directly otherwise.

Spring AOP intercepts only calls that go through the Spring proxy. `this.someStep()` calls inside a workflow body are **not** intercepted. Inject a self-reference to ensure step calls are durable:

```java
@Service
public class MyService {
    @Autowired MyService self;

    @Workflow
    public String myWorkflow() {
        return self.myStep();  // intercepted — durable
        // this.myStep();      // NOT intercepted — runs outside DBOS
    }

    @Step
    public String myStep() { return "result"; }
}
```
