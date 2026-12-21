---
sidebar_position: 65
title: Upgrading Workflow Code
title_meta: Versioning & Upgrading Python Workflow Code
description: Deploy breaking code changes without disrupting long-running Python workflows, using DBOS patching, automatic upgrades, and versioning.
toc_max_heading_level: 3
---

One challenge you may encounter when operating long-running durable workflows in production is **how to deploy breaking changes without disrupting in-progress workflows.**
A breaking change to a workflow is any change in what steps run or the order in which steps run.
The issue is that if a breaking change was made to a workflow, the checkpoints created by a workflow that started on the previous version of the code may not match the steps called by the workflow in the new version of the code, which makes the workflow difficult to recover.

DBOS supports two strategies for safely upgrading workflow code: **patching** and **versioning**.

## Patching

When using patching, you use [`DBOS.patch()`](../reference/contexts.md#patch) to make a breaking change in a conditional.
`DBOS.patch()` returns `True` for new workflows (those started after the breaking change) and `False` for old workflows (those started before the breaking change).
Therefore, if `DBOS.patch()` is `True`, call the new code, else, call the old code.

When using patching, processes running your new code must be able to recover workflows started on your old code.
There are two ways to do this:

1. **Pin the application version.** Set a fixed application version in your configuration, so every deployment of your code shares the same version:

   ```python
   config: DBOSConfig = {
       "name": "dbos-app",
       "system_database_url": os.environ.get("DBOS_SYSTEM_DATABASE_URL"),
       "application_version": "1.0.0",
   }
   DBOS(config=config)
   ```

2. **Enable auto-upgrade.** Give each deployment its own application version, and let DBOS automatically move workflows from older versions to the latest version:

   ```python
   config: DBOSConfig = {
       "name": "dbos-app",
       "system_database_url": os.environ.get("DBOS_SYSTEM_DATABASE_URL"),
       "conductor_key": os.environ.get("DBOS_CONDUCTOR_KEY"),
       "auto_upgrade": True,
   }
   DBOS(config=config)
   ```

   Auto-upgrade is part of the [DBOS Enterprise Extensions](../../enterprise-extensions.md) package; see [Auto-Upgrading Workflows](#auto-upgrading-workflows) for details.

For example, let's say our workflow is:

```python
@DBOS.workflow()
def workflow():
  foo()
  bar()
```

We want to replace the call to `foo()` with a call to `baz()`.
This is a breaking change because it changes what steps run.
We can make this breaking change safely using a patch:

```python
@DBOS.workflow()
def workflow():
  if DBOS.patch("use-baz"):
    baz()
  else:
    foo()
  bar()
```

Now, new workflows will run `baz()`, while old workflows will safely continue through `foo()`.

In [coroutine workflows](./workflow-tutorial.md#coroutine-async-workflows), use `await DBOS.patch_async()` and `await DBOS.deprecate_patch_async()` instead, as `DBOS.patch()` and `DBOS.deprecate_patch()` raise an error when called from a running event loop.

### Deprecating and Removing Patches

Patches don't need to stay in your code forever.
Once all workflows that started before you deployed the patch are complete, you can safely remove patches from your code.
You can use the [list workflows APIs](./workflow-management.md#listing-workflows) to see what workflows are still active.
First, you must deprecate the patch with [`DBOS.deprecate_patch()`](../reference/contexts.md#deprecate_patch).
This safely runs all workflows that contain the patch marker, but does not insert the patch marker into new workflows.
For example, here's how to deprecate the patch above:

```python
@DBOS.workflow()
def workflow():
  DBOS.deprecate_patch("use-baz")
  baz()
  bar()
```

Then, when all workflows that started before you deprecated the patch are complete, you can remove the patch entirely:

```python
@DBOS.workflow()
def workflow():
  baz()
  bar()
```

If any mistakes happen during the process (a breaking change is not patched, or a patch is deprecated or removed prematurely), the workflow will throw a `DBOSUnexpectedStepError` error clearly pointing to the step where the problem occurred.

### How Patching Works

Under the hood, when you call `DBOS.patch()` from a workflow, it attempts to insert a "patch marker" at its current point in your workflow history (this is a new row in the `operation_outputs` table in your database).
If it successfully inserts the patch marker or if the patch marker is already present, then the workflow must be new (it started after the patch, or started before the patch but has not yet reached this point), so `DBOS.patch()` returns `True`.
If there is already a record present in this point in your workflow history, then the workflow must be old (it started before the patch and has already continued past this point), so `DBOS.patch()` returns `False`.

When you deprecate a patch with `DBOS.deprecate_patch()`, new workflows no longer insert patch markers into their workflow history.
However, if a workflow contains the patch marker in its history, it continues past that patch marker, safely ignoring it.
Once all workflows with patch markers are complete, you can safely remove the patch entirely.

### Auto-Upgrading Workflows

:::info
Auto-upgrade is part of the [DBOS Enterprise Extensions](../../enterprise-extensions.md) package.
:::

With auto-upgrade, each deployment of your code has its own [application version](#versioning), and DBOS automatically moves workflows left on older versions to the latest version, where your patched code completes them.
This way, processes running old code never pick up workflows started on new code, which their code can't handle.
Meanwhile, workflows started on old code are upgraded to new code, so you don't have to keep old processes running until those workflows complete.
**Only enable auto-upgrade for a workflow if every breaking change you make to it is [patched](#patching).**

To enable auto-upgrade for all workflows in your application, set `auto_upgrade` in your configuration:

```python
config: DBOSConfig = {
    "name": "dbos-app",
    "system_database_url": os.environ.get("DBOS_SYSTEM_DATABASE_URL"),
    "conductor_key": os.environ.get("DBOS_CONDUCTOR_KEY"),
    "auto_upgrade": True,
}
DBOS(config=config)
```

You can also enable or disable auto-upgrade for individual workflows with the `auto_upgrade` parameter of [`@DBOS.workflow`](../reference/decorators.md#workflow).
A workflow that sets `auto_upgrade=True` is auto-upgraded even if `auto_upgrade` isn't set in your configuration, and a workflow that sets `auto_upgrade=False` is never auto-upgraded:

```python
@DBOS.workflow(auto_upgrade=False)
def workflow_without_patches():
  ...
```

Auto-upgrade runs in the background on processes running the latest application version.
When auto-upgrade runs:

- **`ENQUEUED`, `DELAYED`, and `SUSPENDED` workflows** are upgraded immediately, so they are dequeued by processes running the latest version.
- **`PENDING` workflows** are re-enqueued on the latest version, which then recovers them from their last completed step, just as it would recover a workflow interrupted by a crash.
If a process running old code is still executing such a workflow, DBOS [detects the concurrent execution](../../explanations/concurrent-executions.md) and ensures only one outcome is recorded.
To give processes running old code time to complete their `PENDING` workflows first, set `auto_upgrade_grace_sec`: DBOS then only upgrades `PENDING` workflows once the latest version has been the latest for that many seconds.


## Versioning

When using versioning, DBOS **versions** applications and workflows.
All workflows are tagged with the application version on which they started.
By default, application version is automatically computed from a hash of workflow source code.
However, you can set your own version through configuration.

```python
config: DBOSConfig = {
    "name": "dbos-app",
    "system_database_url": os.environ.get("DBOS_SYSTEM_DATABASE_URL"),
    "application_version": "1.0.0",
}
DBOS(config=config)
```

When DBOS tries to recover workflows, it only recovers workflows whose version matches the current application version.
This prevents unsafe recovery of workflows that depend on different code.

When using versioning, we recommend **blue-green** code upgrades.
When deploying a new version of your code, launch new processes running your new code version, but retain some processes running your old code version.
Direct new traffic to your new processes while your old processes "drain" and complete all workflows of the old code version.
To direct enqueued workflows to processes running the latest version of your code, use [`DBOS.get_latest_application_version`](../reference/contexts.md#get_latest_application_version) to look up the latest version:

```python
from dbos import DBOS, SetEnqueueOptions

DBOS.register_queue("my_queue")

latest_version = DBOS.get_latest_application_version()
with SetEnqueueOptions(app_version=latest_version["version_name"]):
    DBOS.enqueue_workflow("my_queue", my_workflow, arg1, arg2)
```

Or using [`DBOSClient`](../reference/client.md#version-management):

```python
from dbos import DBOSClient, EnqueueOptions

client = DBOSClient(
    system_database_url=os.environ["DBOS_SYSTEM_DATABASE_URL"],
    application_name="my-app",
)

latest_version = client.get_latest_application_version()
options: EnqueueOptions = {
    "workflow_name": "my_workflow",
    "queue_name": "my_queue",
    "app_version": latest_version["version_name"],
}
handle = client.enqueue(options, arg1, arg2)
```

Note that [scheduled workflows](./scheduled-workflows.md) are automatically enqueued to their owning application's latest version.

Then, once all workflows of the old version are complete, you can retire the old code version.
You can use [`DBOS.list_workflows`](../reference/contexts.md#list_workflows) to check if any workflows are still active for a given version:

```python
active = DBOS.list_workflows(
    app_version="1.0.0",
    status=["ENQUEUED", "DELAYED", "SUSPENDED", "PENDING"],
)
if not active:
    print("Safe to retire version 1.0.0")
```

If you need to roll back to a previous version of your code, use [`DBOS.set_latest_application_version`](../reference/contexts.md#set_latest_application_version) to promote that version to latest so new enqueued workflows are directed to it:

```python
DBOS.set_latest_application_version("1.0.0")
```