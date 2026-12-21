---
sidebar_position: 10
title: Learn DBOS Python
description: Learn to build crash-proof Python applications with DBOS, from durable workflows and steps to queues that run tasks in parallel.
pagination_next: python/tutorials/workflow-tutorial
pagination_prev: quickstart
---

This guide shows you how to use DBOS to build Python apps that are **resilient to any failure**.

:::tip
Connect your AI agent to DBOS [skills](./prompting.md) and [MCP server](../conductor/mcp.md). To learn more about building DBOS apps with AI coding agents, see [Develop with AI](../develop-with-ai.md).
:::

## 1. Setting Up Your Environment

Create a folder for your app with a virtual environment, then enter the folder and activate the virtual environment.

<Tabs groupId="operating-systems" className="small-tabs">
<TabItem value="maclinux" label="macOS or Linux">
```shell
python3 -m venv dbos-starter/.venv
cd dbos-starter
source .venv/bin/activate
```
</TabItem>
<TabItem value="win-ps" label="Windows (PowerShell)">
```shell
python3 -m venv dbos-starter/.venv
cd dbos-starter
.venv\Scripts\activate.ps1
```
</TabItem>
<TabItem value="win-cmd" label="Windows (cmd)">
```shell
python3 -m venv dbos-starter/.venv
cd dbos-starter
.venv\Scripts\activate.bat
```
</TabItem>
</Tabs>

Then, install DBOS:

```shell
pip install dbos
```

## 2. Workflows and Steps

DBOS helps you add reliability to your Python programs.
The key feature of DBOS is **workflow functions** comprised of **steps**.
DBOS checkpoints the state of your workflows and steps to its system database.
If your program crashes or is interrupted, DBOS uses this checkpointed state to recover each of your workflows from its last completed step.
Thus, DBOS makes your application **resilient to any failure**.

:::info
DBOS uses a database to durably store workflow and step state.
By default, it uses SQLite, which requires no configuration.
For production use, we recommend connecting your DBOS application to a Postgres database.
You can optionally run these examples with Postgres by setting the `DBOS_SYSTEM_DATABASE_URL` environment variable to a connection string to your Postgres database.
:::

Let's create a simple DBOS program that runs a workflow of two steps.
Create `main.py` and add this code to it:

```python showLineNumbers title="main.py"
import os
from dbos import DBOS, DBOSConfig

@DBOS.step()
def step_one():
    print("Step one completed!")

@DBOS.step()
def step_two():
    print("Step two completed!")

@DBOS.workflow()
def dbos_workflow():
    step_one()
    step_two()

if __name__ == "__main__":
    config: DBOSConfig = {
        "name": "dbos-starter",
        "application_version": "0.1.0",
        "system_database_url": os.environ.get("DBOS_SYSTEM_DATABASE_URL"),
    }
    DBOS(config=config)
    DBOS.launch()
    dbos_workflow()
```

Now, run this code with `python3 main.py`.
Your program should print output like:

```
15:41:06 [    INFO] (dbos:_dbos.py:735) DBOS launched!
Step one completed!
Step two completed!
```

To see durable execution in action, let's modify the app to serve a DBOS workflow from an HTTP endpoint using FastAPI.
Copy this code into `main.py`:

```python showLineNumbers title="main.py"
import os

import uvicorn
from dbos import DBOS, DBOSConfig
from fastapi import FastAPI

app = FastAPI()

@DBOS.step()
def step_one():
    print("Step one completed!")

@DBOS.step()
def step_two():
    print("Step two completed!")

@app.get("/")
@DBOS.workflow()
def dbos_workflow():
    step_one()
    for _ in range(5):
        print("Press Control + C to stop the app...")
        DBOS.sleep(1)
    step_two()

if __name__ == "__main__":
    config: DBOSConfig = {
        "name": "dbos-starter",
        "application_version": "0.1.0",
        "system_database_url": os.environ.get("DBOS_SYSTEM_DATABASE_URL"),
    }
    DBOS(config=config)
    DBOS.launch()
    uvicorn.run(app, host="0.0.0.0", port=8000)
```

Now, install FastAPI with:

```shell
pip install 'fastapi[standard]'
```

Then, start your app with `python3 main.py`.
Then, visit this URL: http://localhost:8000.

In your terminal, you should see an output like:

```shell
INFO:     Uvicorn running on http://0.0.0.0:8000 (Press CTRL+C to quit)
Step one completed!
Press Control + C to stop the app...
Press Control + C to stop the app...
```

Now, press CTRL+C stop your app (press CTRL+C multiple times to force quit it). Then, run `python3 main.py` to restart it. You should see an output like:

```shell
INFO:     Uvicorn running on http://0.0.0.0:8000 (Press CTRL+C to quit)
Press Control + C to stop the app...
Press Control + C to stop the app...
Press Control + C to stop the app...
Press Control + C to stop the app...
Press Control + C to stop the app...
Step two completed!
```

You can see how DBOS **recovers your workflow from the last completed step**, executing step two without re-executing step one.
Learn more about workflows, steps, and their guarantees [here](./tutorials/workflow-tutorial.md).

## 3. Queues and Parallelism

If you need to run many functions concurrently, use DBOS _queues_.
To try them out, copy this code into `main.py`:

```python showLineNumbers title="main.py"
import os
import time

import uvicorn
from dbos import DBOS, DBOSConfig
from fastapi import FastAPI

app = FastAPI()

@DBOS.step()
def dbos_step(n: int):
    time.sleep(5)
    print(f"Step {n} completed!")

@app.get("/")
@DBOS.workflow()
def dbos_workflow():
    print("Enqueueing steps")
    handles = []
    for i in range(10):
        handle = DBOS.enqueue_workflow("example-queue", dbos_step, i)
        handles.append(handle)
    results = [handle.get_result() for handle in handles]
    print(f"Successfully completed {len(results)} steps")

if __name__ == "__main__":
    config: DBOSConfig = {
        "name": "dbos-starter",
        "application_version": "0.1.0",
        "system_database_url": os.environ.get("DBOS_SYSTEM_DATABASE_URL"),
    }
    DBOS(config=config)
    DBOS.launch()
    DBOS.register_queue("example-queue")
    uvicorn.run(app, host="0.0.0.0", port=8000)
```

When you enqueue a function with `DBOS.enqueue_workflow`, DBOS executes it _asynchronously_, running it in the background without waiting for it to finish.
`enqueue_workflow` returns a handle representing the state of the enqueued function.
This example enqueues ten functions, then waits for them all to finish using `handle.get_result()` to wait for each of their handles.

Start your app with `python3 main.py`.
Then, visit this URL: http://localhost:8000.
Wait five seconds and you should see an output like:

```shell
INFO:     Uvicorn running on http://0.0.0.0:8000 (Press CTRL+C to quit)
Enqueueing steps
Step 0 completed!
Step 1 completed!
Step 2 completed!
Step 3 completed!
Step 4 completed!
Step 5 completed!
Step 6 completed!
Step 7 completed!
Step 8 completed!
Step 9 completed!
Successfully completed 10 steps
```

You can see how all ten steps run concurrently&mdash;even though each takes five seconds, they all finish at the same time.
Learn more about DBOS queues [here](./tutorials/queue-tutorial.md).

## 4. Connecting to DBOS Conductor

[Conductor](../conductor/overview.md) is the control plane for your durable workflows, providing distributed workflow recovery, observability, and management.
Once you connect your app to Conductor, you can view and manage all its workflows and queued tasks from the [DBOS Console](https://console.dbos.dev).

To connect your app to Conductor, first sign up for an account on the [DBOS Console](https://console.dbos.dev/login-redirect).

Then, install [`dbosctl`](../conductor/reference/dbosctl.md), the Conductor command-line client.
On Windows, [download a release binary](https://github.com/dbos-inc/dbos-ctl/releases) instead.

```shell
curl -sSfL https://raw.githubusercontent.com/dbos-inc/dbos-ctl/main/install.sh | sh
```

Next, configure a `dbosctl` profile and log in.
`dbosctl login` prints a URL and a code for you to approve in your browser.

```shell
dbosctl config set dbos --managed
dbosctl login
```

Then, register your application with Conductor and create an API key.
The name you register must match the `name` in your DBOS configuration.
The key's secret is printed once and cannot be retrieved afterwards, so copy it now.

```shell
dbosctl app register dbos-starter
dbosctl api-key create dbos-starter-key
```

Next, install the `dbos-enterprise` package, which DBOS requires to connect to Conductor:

```shell
pip install "dbos[enterprise]"
```

Then, supply your API key to your app through the `conductor_key` configuration option.
Update the configuration in `main.py` to read the key from an environment variable:

```python showLineNumbers title="main.py"
    config: DBOSConfig = {
        "name": "dbos-starter",
        "application_version": "0.1.0",
        "system_database_url": os.environ.get("DBOS_SYSTEM_DATABASE_URL"),
        "conductor_key": os.environ.get("DBOS_CONDUCTOR_KEY"),
    }
```

Finally, set the `DBOS_CONDUCTOR_KEY` environment variable to the key you created and restart your app:

```shell
export DBOS_CONDUCTOR_KEY=<your-api-key>
python3 main.py
```

Your app is now connected to Conductor!
Launch a workflow by visiting http://localhost:8000, then watch it execute in real time from the [DBOS Console](https://console.dbos.dev).
Learn more about Conductor [here](../conductor/overview.md).

Congratulations!  You've finished the DBOS Python guide.
Next, you should:
- Learn how to [**add DBOS to your own application**](./integrating-dbos.md).
- Check out some [**example applications**](../examples/index.md).
