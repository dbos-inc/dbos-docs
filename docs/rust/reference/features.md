---
sidebar_position: 15
title: Cargo Features
description: Reference for the Cargo features of the dbos crate, including the durable execution engine, macros, and async runtime support in DBOS for Rust.
---

The [`dbos`](https://crates.io/crates/dbos) crate's Cargo features:

| Feature | Default | What it turns on |
|---|---|---|
| `engine` | yes | The durable execution engine: the lifecycle, workflows, steps, queues, messaging, schedules and the client. Without it, only the system-database layer (`dbos::sysdb`) is left. |
| `macros` | yes | [`select_step!`](https://docs.rs/dbos/latest/dbos/macro.select_step.html), the durable race. It is a procedural macro, so it adds `syn` and `quote` to the build. Implies `engine`. |
| `runtime-tokio` | yes | Runs DBOS's background tasks and timers on [Tokio](https://tokio.rs). |
| `runtime-smol` | no | Runs them on [smol](https://github.com/smol-rs/smol). |
| `runtime-async-global-executor` | no | Runs them on [async-global-executor](https://github.com/async-rs/async-global-executor). |

At least one runtime feature is required.
Several may be enabled; DBOS then picks one when it runs, as [Async Runtimes](../tutorials/async-runtimes.md#enabling-more-than-one-runtime) describes.

To use smol instead of Tokio:

```toml
[dependencies]
dbos = { version = "0.7", default-features = false, features = ["engine", "macros", "runtime-smol"] }
```

## dbos-enterprise

The `dbos-enterprise` crate, which provides the [DBOS Enterprise Extensions](../../enterprise-extensions.md), has the same three runtime features, also defaulting to `runtime-tokio`.
Enable the one you enable on `dbos`:

```toml
[dependencies]
dbos = { version = "0.7", default-features = false, features = ["engine", "macros", "runtime-smol"] }
dbos-enterprise = { version = "0.7", default-features = false, features = ["runtime-smol"] }
```

Its `s3` feature, off by default, adds the [S3 external store](../tutorials/external-storage.md), which runs on Tokio only.

`dbos` and `dbos-enterprise` must be at exactly the same version, so upgrade them together.
