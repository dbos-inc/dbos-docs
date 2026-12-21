---
sidebar_position: 5
title: Production Checklist
description: Production checklist for durable workflows with DBOS, covering Postgres sizing and connections, scalability, availability, and safe library upgrades.
toc_max_heading_level: 3
---

This page describes best practices you should follow when operating a DBOS application in production.

## Managing Postgres

DBOS is entirely built on Postgres.
Here are some recommendations for configuring a Postgres database to best work with DBOS.

**Use any Postgres** - DBOS is compatible with any Postgres database, including standard self-hosted Postgres, RDS, Aurora, Google Cloud SQL, Azure PostgreSQL, Supabase, Neon, Planetscale, TimescaleDB, AlloyDB, PgDog, etc.

**If using a connection pooler, use it in session mode** - Connect your DBOS applications to your Postgres database either directly or using a connection pooler in session mode. Do not use a connection pooler in transaction mode as some Postgres features that DBOS uses (e.g., LISTEN/NOTIFY) are not compatible with it. [This page](https://www.pgbouncer.org/features.html) documents the differences.

**Configure a retention policy** - You should limit how much workflow history DBOS keeps in your system database. If you use Conductor, you can configure a [retention policy](../conductor/retention.md) for your application from the DBOS Console.


**Manage the DBOS schema** - DBOS creates tables for its internal state in its [system database](../explanations/system-tables.md).
By default, a DBOS application automatically creates these on startup.
However, in production environments, a DBOS application may not run with sufficient privilege to create databases or tables.
In that case, the [`dbosctl sysdb migrate`](../conductor/reference/dbosctl.md#dbosctl-sysdb-migrate) command can be run with a privileged user to create all DBOS system tables or migrate them to the latest version.
Then, a DBOS application can run with lower privilege (requiring only access to the DBOS tables in the system database).
If your database is managed by a DBA, `dbosctl sysdb migrate` can also print the SQL for them to apply instead of running it itself.

## Scalability

You can easily scale a DBOS application by adding more servers to it, so the scalability of DBOS is fundamentally determined by the database it is connected to.
We recommend taking these steps in Postgres to guarantee the scalability of your application.

**Database Sizing** - As a rule of thumb, each Postgres vCPU can process about 1,000 workflows or steps per second with DBOS.
For example, in [benchmarks](https://www.dbos.dev/blog/one-million-workflows), a single 16-vCPU Postgres server sustained 20K workflows or steps per second.
When sizing your database for DBOS, we recommend using that number (scaled to your actual workload size) as a starting point then measuring usage in practice.

**Monitor Connection Usage** - You can check the maximum number of connections your Postgres database can accept by running `SHOW max_connections;`.
Typically, a Postgres database can support 100 connections per gigabyte of memory.
You should make sure you have enough connections to support all your DBOS application servers.
You can configure the maximum number of connections a DBOS application can make through the `sys_db_pool_size`/`systemDatabasePoolSize` configuration parameter.
We do not recommend setting this to less than 5.

**Monitor Database Usage** - A DBOS workflow requires two-three database writes (one at the beginning to checkpoint its input, one at the end to checkpoint its outcome, and optionally one to dequeue it if it was enqueued) plus one additional write per step (to checkpoint the step's outcome).
The size of each write depends on the size of the checkpointed inputs and outputs, so keep large objects such as files out of them using external storage ([Python](../python/tutorials/external-storage.md), [TypeScript](../typescript/tutorials/external-storage.md), [Go](../golang/tutorials/external-storage.md), [Rust](../rust/tutorials/external-storage.md)).
In [benchmarks](https://www.dbos.dev/blog/one-million-workflows), a DBOS application using a single 16-vCPU Postgres server can sustain a throughput of 20K workflows or steps per second.
In practice, if your expected load exceeds 1K workflows or steps per second, you should perform load tests to verify your Postgres database can handle the load or if you need a larger instance.
If it approaches or exceeds 20K workflows or steps per second, we recommend [sharding](../python/tutorials/sharding.md) workflows across multiple Postgres servers, which scales linearly to over 1M workflows or steps per second.

## Availability

To maximize availability of your DBOS application, we recommend using a highly available Postgres database.
Most cloud Postgres providers provide multi-AZ replication with automatic failover, so your database can seamlessly fail over to a backup if anything goes wrong.
Note that there is nothing DBOS-specific about this&mdash;we recommend following industry best practices for maximizing Postgres availability.

If your Postgres database does become unavailable, all DBOS applications connected to it will pause workflow execution until they reconnect.
When your database becomes available again, they will seamlessly resume.

If you use [DBOS Conductor](../conductor/overview.md), note that it is off your application's workflow execution path, so its availability does not affect the availability of your applications.
If your connection to Conductor is interrupted, your applications will continue operating normally.
All Conductor features (recovery, observability, workflow management) will automatically resume once connectivity is restored.

## Upgrading the DBOS Library

We recommend regularly upgrading the DBOS library to its latest version to take advantage of new features.
All implementations of the DBOS library follow strict semantic versioning.
Minor version upgrades do not introduce breaking changes.
Major version upgrades may introduce breaking changes, but these are always documented in the release notes.
New library versions are always announced on GitHub ([Python](https://github.com/dbos-inc/dbos-transact-py/releases), [TypeScript](https://github.com/dbos-inc/dbos-transact-ts/releases), [Go](https://github.com/dbos-inc/dbos-transact-golang/releases), [Java](https://github.com/dbos-inc/dbos-transact-java/releases), [Rust](https://github.com/dbos-inc/dbos-transact-rust/releases)) and on the [community Discord](https://discord.com/invite/jsmC6pXGgX).
