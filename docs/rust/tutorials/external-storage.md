---
sidebar_position: 75
title: External Storage
title_meta: Store Large Workflow Data in S3 with Rust
description: Handle large files and datasets in Rust workflows by keeping them in Amazon S3 or another store and checkpointing only a reference with DBOS.
toc_max_heading_level: 3
---

:::info
External storage is part of the [DBOS Enterprise Extensions](../../enterprise-extensions.md) package.
:::

DBOS checkpoints workflow inputs, step outputs, and workflow outputs in your system database, which isn't a good fit for large objects such as files or datasets.
With **external storage**, you keep large objects in a separate store such as [Amazon S3](https://aws.amazon.com/s3/) and checkpoint only a small reference to each one.

## Setting Up External Storage

Add the `dbos-enterprise` crate at exactly the same version as `dbos`, with its `s3` feature, and the AWS SDK for Rust:

```shell
cargo add dbos-enterprise --features s3
cargo add aws-config aws-sdk-s3
```

Then, set `external_stores` in your DBOS configuration:

```rust
use dbos::{Config, DBOS};
use dbos_enterprise::{S3ExternalStore, S3ExternalStoreOptions};

let aws = aws_config::load_defaults(aws_config::BehaviorVersion::latest()).await;
let store = S3ExternalStore::new_with(
    aws_sdk_s3::Client::new(&aws),
    "my-bucket",
    S3ExternalStoreOptions {
        prefix: "dbos".to_owned(),
        ..S3ExternalStoreOptions::default()
    },
);

let config = Config {
    enterprise: Some(dbos_enterprise::enterprise()),
    conductor_key: Some(std::env::var("DBOS_CONDUCTOR_KEY")?),
    app_version: Some("0.1.0".to_owned()),
    external_stores: store.into(),
    ..Config::from_env("my-app")
};
let dbos = DBOS::new(config);
```

DBOS provides two stores, and you can also [write your own](#custom-stores):

- `S3ExternalStore::new(client, bucket)` stores objects in an S3 bucket. It requires the `s3` feature and runs on Tokio only.
- `FilesystemExternalStore::new(root)` stores objects as files under a directory, for development and testing.

## Storing and Loading Objects

Call [`dbos::store_external_object`](../reference/methods.md#store_external_object) to upload a value.
It returns an [`ExternalObjectRef`](../reference/methods.md#externalobjectref), a small reference you can return from a step or workflow or pass as a workflow input.
When you need the value, call [`dbos::load_external_object`](../reference/methods.md#load_external_object) on the reference from a step:

```rust
use dbos::{ExternalObjectRef, step};

async fn generate() -> dbos::Result<ExternalObjectRef<Vec<f64>>> {
    let readings: Vec<f64> = (0..10_000_000).map(f64::from).collect();
    // Uploads to the store. Only this small reference is checkpointed.
    dbos::store_external_object(&readings).await
}

async fn summarize(readings: &ExternalObjectRef<Vec<f64>>) -> dbos::Result<f64> {
    let readings = dbos::load_external_object(readings).await?;
    Ok(readings.iter().sum::<f64>() / readings.len() as f64)
}

async fn pipeline(_: ()) -> dbos::Result<f64> {
    let readings = step("generate", generate).await?;
    step("summarize", || summarize(&readings)).await
}
```

You can store objects from a step or from workflow code, where DBOS runs the upload as a step.
You can't load objects from workflow code: that returns `Error::InWorkflowBody`.
Load them in a step and use them there, returning only a small result, because a step's return value is checkpointed.

For the best performance with large objects, store bytes by wrapping them in [`ExternalBytes`](https://docs.rs/dbos/latest/dbos/struct.ExternalBytes.html).
They are uploaded as is, without being serialized, and load as a `Vec<u8>`:

```rust
async fn store_file(path: &str) -> dbos::Result<ExternalObjectRef<Vec<u8>>> {
    let file = std::fs::read(path).expect("the file is readable");
    dbos::store_external_object(dbos::ExternalBytes(file)).await
}
```

### Naming Objects

By default, each call to `store_external_object` creates a new object with a random key.
If you set a `key`, storing under that key again overwrites the object, so a step that retries doesn't leave extra copies behind:

```rust
use dbos::StoreExternalObjectOptions;

async fn store_report(report: &Report) -> dbos::Result<ExternalObjectRef<Report>> {
    let options = StoreExternalObjectOptions {
        key: Some("reports/final.json".to_owned()),
        ..StoreExternalObjectOptions::default()
    };
    dbos::store_external_object_with(report, options).await
}
```

Keys are scoped to the workflow that owns the object, so two workflows can use the same key.
A key can contain up to 512 characters. Separate its segments with `/`. Start each segment with a letter or digit, and use only letters, digits, `.`, `_`, `=` and `-`.
If you overwrite an object with a different value, references to the old value can no longer be loaded and return `Error::ExternalObjectIntegrity`.

### Using Multiple Stores

If you configure several stores, each needs a unique store ID and you must choose one with `store_id` when storing.
Loading uses the store named in the reference:

```rust
use std::sync::Arc;

use dbos::{ExternalStore, ExternalStores};
use dbos_enterprise::S3ExternalStore;

fn stores(client: aws_sdk_s3::Client) -> ExternalStores {
    let main: Arc<dyn ExternalStore> = Arc::new(S3ExternalStore::new(client.clone(), "my-bucket"));
    let archive: Arc<dyn ExternalStore> = Arc::new(S3ExternalStore::new(client, "archive-bucket"));
    ExternalStores::new([main, archive])
}

async fn store_in_archive(data: &Report) -> dbos::Result<ExternalObjectRef<Report>> {
    let options = StoreExternalObjectOptions {
        store_id: Some("s3://archive-bucket".to_owned()),
        ..StoreExternalObjectOptions::default()
    };
    dbos::store_external_object_with(data, options).await
}
```

A store's ID defaults to its location, such as `s3://my-bucket/dbos`.
Don't change the ID of a store while references to it exist.
To be able to move a store's data to a new location, set `store_id` in `S3ExternalStoreOptions` or `FilesystemExternalStoreOptions` to a name that doesn't depend on the location.

### Caching

When a workflow stores or loads an object, DBOS keeps the object in memory until the workflow stops running in that process.
Later loads of that object in the same process read it from memory instead of downloading it again.
For example, in the `pipeline` workflow [above](#storing-and-loading-objects), `summarize` reads the readings that `generate` stored without downloading them.

Each load returns its own copy of the value, so changing a loaded value doesn't affect later loads.
Outside a workflow, and in a [`Client`](../reference/client.md), DBOS never caches objects.

Caching is on by default.
For a value too large to keep in memory, set `cache: false` in `StoreExternalObjectOptions` when storing it and in `LoadExternalObjectOptions` when loading it.
A load with `cache: false` still reads an object that is already cached.

## Storing Objects Outside a Workflow

Outside a workflow, you must name the workflow that owns the object.
The workflow doesn't have to exist yet, so you can use a [`Client`](../reference/client.md#external-storage) to upload a large input and then enqueue a workflow to process it.
The client must connect directly to the system database, and be configured with the same stores as your application:

```rust
use dbos::{
    Client, ClientConfig, ClientConnection, ClientDatabase, EnqueueOptions, ExternalBytes,
    ExternalStores, WorkflowHandle,
};

async fn submit(stores: ExternalStores, large_input: Vec<u8>) -> dbos::Result<u64> {
    let database_url = std::env::var("DBOS_SYSTEM_DATABASE_URL").expect("the URL is set");
    let client = Client::connect(ClientConfig {
        connection: ClientConnection::Database(ClientDatabase {
            external_stores: stores,
            enterprise: Some(dbos_enterprise::enterprise()),
            ..ClientDatabase::new(&database_url)
        }),
        ..ClientConfig::new(&database_url)
    })
    .await?;

    let workflow_id = uuid::Uuid::new_v4().to_string();
    let input = client
        .store_external_object(&workflow_id, ExternalBytes(large_input))
        .await?;
    let options = EnqueueOptions {
        workflow_id: Some(&workflow_id),
        ..EnqueueOptions::new("example_queue")
    };
    let handle: WorkflowHandle<u64> = client
        .enqueue_with("process_input", input, options)
        .await?;
    handle.result().await
}
```

In your application, you can instead call [`store_external_object_with`](../reference/methods.md#store_external_object) on your `DBOS` instance and set `owner`.

## Object Lifetime

Every object is owned by a workflow: by default, the workflow that stored it.
DBOS doesn't delete an object while its owner exists.
Once the owner has been deleted, either by a [retention policy](../../conductor/retention.md) or with [`delete`](../reference/methods.md#delete), a retention run deletes the object from its store once the object is older than the retention cutoff.
Without a retention policy, objects are never deleted.

Only the owner keeps an object alive.
If you fork a workflow and then delete the original, references held by the fork stop working and return `Error::ExternalObjectMissing`.

## Custom Stores

To use another storage system, implement the [`ExternalStore`](../reference/methods.md#externalstore) trait and pass an instance in `external_stores`:

```rust
use dbos::Bytes;

type StoreError = Box<dyn std::error::Error + Send + Sync>;

struct MyStore;

#[dbos::async_trait]
impl dbos::ExternalStore for MyStore {
    fn store_id(&self) -> &str {
        "my-store"
    }

    async fn put(&self, key: &str, data: Bytes) -> Result<(), StoreError> {
        todo!("write the object, replacing any object with this key")
    }

    async fn get(&self, key: &str) -> Result<Option<Bytes>, StoreError> {
        todo!("return the object, or None if no object has this key")
    }

    async fn delete(&self, keys: &[String]) -> Result<(), StoreError> {
        todo!("delete the objects, ignoring keys with no object")
    }
}
```

Each method should retry its own transient failures.
