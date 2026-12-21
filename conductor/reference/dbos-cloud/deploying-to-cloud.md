# Deploying to DBOS Cloud

> Deploy a durable application to DBOS Cloud, a serverless platform with autoscaling, managed workflow recovery, and built-in observability.

:::info
To use DBOS Cloud, please [contact sales](https://dbos.dev/contact).
:::

Any application built with DBOS can be deployed to DBOS Cloud.
DBOS Cloud is a serverless platform for durably executed applications.
It provides:

- [**Application hosting and autoscaling**](./application-management.md): Managed hosting of your application in the cloud, automatically scaling to millions of users. Applications are charged only for the CPU time they actually consume.
- [**Managed workflow recovery**](./application-management.md): If a cloud executor is interrupted, crashed, or restarted, each of its workflows is automatically recovered by another executor.
- [**Workflow and queue management**](./workflow-management.md): Dashboards of all active and past workflows and all queued tasks, including their status, inputs, outputs, and steps, scaling to billions of workflows. Cancel, resume, or fork any workflow execution and manage the tasks in your distributed queues.

## Deploying Your App to DBOS Cloud

**Python**

#### 1. Install the DBOS Cloud CLI

The Cloud CLI requires Node.js 20 or later.

<details>
<summary>Instructions to install Node.js</summary>

**macOS or Linux**

   Run the following commands in your terminal:

   ```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash

export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"  # This loads nvm

nvm install 22
nvm use 22
   ```

**Windows**

Download Node.js 20 or later from the [official Node.js download page](https://nodejs.org/en/download) and install it.
After installing Node.js, create the following folder: `C:\Users\%user%\AppData\Roaming\npm`
(`%user%` is the Windows user on which you are logged in).

</details>

Run this command to install it.

```shell
npm i -g @dbos-inc/dbos-cloud@latest
```

#### 2. Create a requirements.txt File

Create a `requirements.txt` file listing your application's dependencies.

DBOS Cloud connects your application to [Conductor](../../overview.md) and uses OpenTelemetry to export its logs and traces.
Before generating `requirements.txt`, install the DBOS enterprise and OpenTelemetry dependencies through `pip install "dbos[enterprise,otel]"`.
The enterprise dependencies are required: without them, your application fails to launch on DBOS Cloud.

```shell
pip freeze > requirements.txt
```

#### 3. Define a Start Command

Set the `start` command in the `runtimeConfig` section of your [`dbos-config.yaml`](../../../python/reference/configuration.md) to your application's launch command.

If your application includes an HTTP server, configure it to listen on port 8000.

To test that it works, try launching your application with `dbos start`.

```yaml
runtimeConfig:
  start:
    - "fastapi run"
```

#### 4. Deploy to DBOS Cloud

Run this single command to deploy your application to DBOS Cloud!

```shell
dbos-cloud app deploy
```

**TypeScript**

#### 1. Install the DBOS Cloud CLI

Run this command to install the Cloud CLI globally.

```shell
npm i -g @dbos-inc/dbos-cloud@latest
```

As DBOS Cloud uses OpenTelemetry to export your application's logs and traces, you must install the DBOS OpenTelemetry dependencies into your application:

```shell
npm i @dbos-inc/otel@latest
```

DBOS Cloud also connects your application to [Conductor](../../overview.md), which requires the DBOS enterprise package.
Install it at the same minor version as `@dbos-inc/dbos-sdk`; without it, your application fails to launch on DBOS Cloud:

```shell
npm i @dbos-inc/dbos-enterprise
```

#### 2. Define a Start Command

Set the `start` command in the `runtimeConfig` section of your [`dbos-config.yaml`](../../../typescript/reference/configuration.md) to your application's launch command.

If your application includes an HTTP server, configure it to listen on port 3000.

To test that it works, try launching your application with `npx dbos start`.

```yaml
runtimeConfig:
  start:
    - "npm start"
```

#### 3. Deploy to DBOS Cloud

Run this single command to deploy your application to DBOS Cloud!

```shell
dbos-cloud app deploy
```

**Go**

#### 1. Install the DBOS Cloud CLI

The Cloud CLI requires Node.js 20 or later.

<details>
<summary>Instructions to install Node.js</summary>

**macOS or Linux**

   Run the following commands in your terminal:

   ```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash

export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"  # This loads nvm

nvm install 22
nvm use 22
   ```

**Windows**

Download Node.js 20 or later from the [official Node.js download page](https://nodejs.org/en/download) and install it.
After installing Node.js, create the following folder: `C:\Users\%user%\AppData\Roaming\npm`
(`%user%` is the Windows user on which you are logged in).

</details>

Run this command to install it.

```shell
npm i -g @dbos-inc/dbos-cloud@latest
```

#### 2. Configure DBOS

Your DBOSContext [Config](../../../golang/reference/dbos-context.md) must be set with:
- `DatabaseURL` (or your custom `pgxpool`) must point to an environment variable named `DBOS_SYSTEM_DATABASE_URL`

```go
dbos.Config{
    AppName:            "dbos-starter",
    ApplicationVersion: "0.1.0",
    DatabaseURL:        os.Getenv("DBOS_SYSTEM_DATABASE_URL"),
}
```

#### 3. Provide a configuration file

In a file named `dbos-config.yaml`, set these fields:
- `name`: your application name. Must match `AppName` in your `dbos.Config`
- `language`: must be `go`

```yaml
name: your-app-name
language: go
```

#### 4. Deploy to DBOS Cloud

Finally, build your application under the name `main`, against linux/amd64, then run this command to deploy your application to DBOS Cloud!

:::info
DBOS Cloud will serve HTTP traffic on port 8080. Make sure to use that port when configuring web servers.
:::

```shell
GOOS=linux GOARCH=amd64 go build -o main .
dbos-cloud app deploy
```

## DBOS Cloud How-Tos

### HTTP Serving & Port Numbers

DBOS Cloud provides your application with an HTTPS URL and routes traffic to it.
It expects applications to listen for HTTP requests on port 3000 (TypeScript), port 8000 (Python), or port 8080 (Go and Java).

### Environment Management

We recommend you configure your application with environment variables.
You can use [DBOS Cloud secrets](./secrets.md) to pass environment variables to your cloud application.
You can even [import secrets](./secrets.md#importing-secrets) into DBOS Cloud from a `.env` file.

### Database Setup

#### System Database

DBOS Cloud automatically constructs a system database for your application.
You can access it at `DBOS_SYSTEM_DATABASE_URL`.
You should not attempt to override or modify this URL.

#### Cloud-Provided Application Databases

You may connect an application database to your application through DBOS Cloud.
If you do, connection information is provided via the `DBOS_DATABASE_URL` environment variable.

You may optionally direct DBOS Cloud to run migrations to set up your application's database schema by specifying migration commands in your `dbos-config.yaml` file:

```yaml
migrate:
  - npx knex migrate:latest
```

DBOS Cloud will provide a database URL to your migrations through the `DBOS_DATABASE_URL` environment variable.
