---
sidebar_position: 112
title: External Storage
title_meta: Store Large Workflow Data in S3 with Go
description: Handle large files and datasets in Go workflows by keeping them in Amazon S3 or another store and checkpointing only a reference with DBOS.
toc_max_heading_level: 3
---

:::info
External storage is part of the [DBOS Enterprise Extensions](../../enterprise-extensions.md) package.
:::

DBOS checkpoints workflow inputs, step outputs, and workflow outputs in your system database, which isn't a good fit for large objects such as files or datasets.
With **external storage**, you keep large objects in a separate store such as Amazon S3 and checkpoint only a small reference to each one.

## Setting Up External Storage

Install the [DBOS Enterprise Extensions](../reference/configuration.md#dbos-transact-enterprise) and configure `ExternalStores` in `dbos.Config`.
For development and testing, use a local directory.

```go
import (
    "context"
    "os"

    "github.com/dbos-inc/dbos-transact-golang/dbos"
    _ "go.dbos.dev/dbos-enterprise-go"
    "go.dbos.dev/dbos-enterprise-go/externalstorage"
)

func newApp() (dbos.Context, error) {
    store, err := externalstorage.NewFilesystemStore("./objects")
    if err != nil {
        return nil, err
    }
    return dbos.NewContext(context.Background(), dbos.Config{
        AppName:               "reports",
        DatabaseURL:           os.Getenv("DBOS_SYSTEM_DATABASE_URL"),
        TransactEnterpriseKey: os.Getenv("DBOS_TRANSACT_ENTERPRISE_KEY"),
        ExternalStores:        []dbos.ExternalStore{store},
    })
}
```

For a distributed application, use a store all your executors can access.
To use S3, import `go.dbos.dev/dbos-enterprise-go/externalstorage/s3store` and pass an AWS SDK for Go v2 `*s3.Client` and a bucket name.

```go
store := s3store.New(client, "my-bucket", s3store.WithPrefix("dbos"))
```

Pass `s3store.WithTransferOptions` to configure the AWS transfer manager for uploads.

You can also [write your own store](../reference/methods.md#externalstore).

## Storing and Loading Objects

Call [`dbos.StoreExternalObject`](../reference/methods.md#storeexternalobject) to upload a value.
It returns a small [`dbos.ExternalObjectRef`](../reference/methods.md#externalobjectref) that you can return from a step or workflow or pass as a workflow input.
When you need the value, call [`dbos.LoadExternalObject`](../reference/methods.md#loadexternalobject) from a step.
For example, this workflow generates a dataset in one step and computes its mean in another.

```go
func pipeline(ctx dbos.Context, _ string) (float64, error) {
    ref, err := dbos.RunAsStep(ctx, func(stepCtx context.Context) (dbos.ExternalObjectRef, error) {
        readings := []float64{12, 14, 16}
        return dbos.StoreExternalObject(stepCtx.(dbos.Context), readings)
    }, dbos.WithStepName("generate"))
    if err != nil {
        return 0, err
    }

    return dbos.RunAsStep(ctx, func(stepCtx context.Context) (float64, error) {
        readings, err := dbos.LoadExternalObject[[]float64](stepCtx.(dbos.Context), ref)
        if err != nil {
            return 0, err
        }
        var sum float64
        for _, reading := range readings {
            sum += reading
        }
        return sum / float64(len(readings)), nil
    }, dbos.WithStepName("summarize"))
}
```

You can also store objects directly from workflow code, where DBOS runs the upload as a step.
You can't load objects directly from workflow code. Load and use them inside a step and return only a small result, because DBOS checkpoints the step's return value.
For large files, store a `[]byte`. DBOS uploads the bytes as is and skips serialization.

### Naming Objects

By default, each call creates a new object with a random key.
Pass `dbos.WithExternalObjectKey("reports/final.json")` to overwrite the same object when a step retries.
Keys are scoped to the owning workflow, so two workflows can use the same key.
A key can contain up to 512 characters. Separate path segments with `/`. Start each segment with an ASCII letter or digit and use only letters, digits, `.`, `_`, `=`, and `-`.
If you overwrite an object with different bytes, loading the new bytes with the old reference returns an error matching `dbos.ErrExternalObjectIntegrity`.

### Using Multiple Stores

Each store needs a unique, stable ID. By default, DBOS uses the store's location, such as `s3://my-bucket/dbos`.
When you configure several stores, select one with `dbos.WithExternalStoreID("reports")` when storing.
Loading uses the ID in the reference.
To move data without changing existing references, give the store an ID independent of its location with `s3store.WithStoreID("reports")` or `externalstorage.WithFilesystemStoreID("reports")`.

### Caching

When a workflow stores or loads an object, DBOS keeps its bytes in memory while the workflow runs on that process.
In the example above, `summarize` can read the readings from `generate` without downloading them again.
Each load returns its own copy. Outside a workflow and on a standalone client, DBOS doesn't cache objects.

For a value too large to keep in memory, pass `dbos.WithStoreCache(false)` when storing and `dbos.WithLoadCache(false)` when loading.
A load can still read an object that's already cached.

## Storing Objects Outside a Workflow

Outside a workflow, specify the ID of the workflow that owns the object.
The workflow doesn't have to exist yet, so you can use a [DBOS client](../reference/dbos-context.md#newclient) to upload a large input and then enqueue a workflow to process it.
Connect directly to the system database and configure `ClientConfig.ExternalStores` with the same stores as the application.

```go
func submit(client dbos.Client, workflowID string, data []byte) error {
    ref, err := dbos.StoreExternalObject(client, data, dbos.WithExternalObjectOwner(workflowID))
    if err != nil {
        return err
    }
    _, err = dbos.Enqueue[int](client, "reports", "ProcessReport", ref,
        dbos.WithEnqueueWorkflowID(workflowID))
    return err
}
```

## Object Lifetime

By default, the workflow that stores an object owns it.
DBOS keeps the object as long as its owner exists.
After the owner is [deleted](../reference/methods.md#deleteworkflow), a [retention](../../conductor/retention.md) run removes the object once it's older than the retention cutoff.
Without a retention policy, DBOS doesn't automatically delete external objects.

Only the owner keeps an object alive. If you fork a workflow and delete the original, the fork's references can stop working after cleanup.
Loading a missing object returns an error matching `dbos.ErrExternalObjectMissing`.
