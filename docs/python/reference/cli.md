---
sidebar_position: 150
title: DBOS CLI
title_meta: DBOS Python CLI Reference
description: Command reference for the DBOS Python CLI, for listing, cancelling, resuming, and forking workflows, running migrations, and starting your app.
---

## Workflow Management Commands

These commands all require the URL of your DBOS system database.
You can supply this URL through the `--sys-db-url` argument or through a [`dbos-config.yaml` configuration file](./configuration.md#dbos-configuration-file).

### dbos workflow list

**Description:**
List workflows run by your application in JSON format ordered by recency (most recently started workflows last).

**Arguments:**
- `-s, --sys-db-url URL`: Your DBOS system database URL.
* `-l, --limit INTEGER`: Limit the results returned  [default: 10]
* `-u, --user TEXT`: Retrieve workflows run by this user
* `-t, --start-time TEXT`: Retrieve workflows starting after this timestamp (ISO 8601 format)
* `-e, --end-time TEXT`: Retrieve workflows starting before this timestamp (ISO 8601 format)
* `-S, --status TEXT`: Retrieve workflows with this status (PENDING, SUCCESS, ERROR, MAX_RECOVERY_ATTEMPTS_EXCEEDED, ENQUEUED, DELAYED, SUSPENDED, or CANCELLED)
* `-v, --application-version TEXT`: Retrieve workflows with this application version
* `-n, --name TEXT`: Retrieve workflows with this name
* `-a, --application-name TEXT`: Retrieve workflows owned by this application (workflows owned by no application are always included)
* `-d, --sort-desc`: Sort the results in descending order (newest first)
* `-o, --offset INTEGER`: Offset for pagination
* `--schema TEXT`: The schema name for the DBOS system tables. Defaults to `dbos`.

**Output:**
A JSON-formatted list of [workflow statuses](./contexts#workflow-status).

### dbos workflow get

**Description:**
Retrieve information on a workflow run by your application.

**Arguments:**
- `<workflow-id>`: The ID of the workflow to retrieve
- `-s, --sys-db-url URL`: Your DBOS system database URL.
- `--schema TEXT`: The schema name for the DBOS system tables. Defaults to `dbos`.

**Output:**
A JSON-formatted [workflow status](./contexts#workflow-status).

### dbos workflow steps

**Arguments:**
- `<workflow-id>`: The ID of the workflow to retrieve
- `-s, --sys-db-url URL`: Your DBOS system database URL.
- `--schema TEXT`: The schema name for the DBOS system tables. Defaults to `dbos`.

**Output:**
A JSON-formatted list of [workflow steps](./contexts#list_workflow_steps).

### dbos workflow cancel

**Description:**
Cancel a workflow so it is no longer automatically retried or restarted.
If the workflow is executing, it is interrupted at the beginning of its next step.

**Arguments:**
- `<workflow-id>`: The ID of the workflow to cancel
- `-s, --sys-db-url URL`: Your DBOS system database URL.
- `--schema TEXT`: The schema name for the DBOS system tables. Defaults to `dbos`.

### dbos workflow resume

**Description:**
Resume a workflow from its last completed step.
You can use this to resume workflows that are cancelled or that have exceeded their maximum recovery attempts.

**Arguments:**
- `<workflow-id>`: The ID of the workflow to resume.
- `-s, --sys-db-url URL`: Your DBOS system database URL.
- `--schema TEXT`: The schema name for the DBOS system tables. Defaults to `dbos`.

### dbos workflow fork

**Description:**
Fork a new execution of a workflow, starting at a given step.
This new workflow has a new workflow ID.
Unless you pin it with `--application-version`, it is not tagged with any application version, so it is dequeued by an executor running the latest application version.
Forking from step N copies the results of all previous steps to the new workflow, which then starts running from step N.

**Arguments:**
* `<workflow-id>`: The ID of the workflow to fork.
- `-s, --sys-db-url URL`: Your DBOS system database URL.
* `-f, --forked-workflow-id`: Custom ID for the forked workflow
* `-v, --application-version`: Custom application version for the forked workflow
* `-S, --step INTEGER`: Restart from this step [default: 1]
- `--schema TEXT`: The schema name for the DBOS system tables. Defaults to `dbos`.

**Output:**
A JSON-formatted [workflow status](./contexts#workflow-status).

### dbos workflow queue list

**Description:**
Lists all currently enqueued tasks in JSON format ordered by recency (most recently enqueued functions last).

**Arguments:**
- `-s, --sys-db-url URL`: Your DBOS system database URL.
* `-l, --limit INTEGER`: Limit the results returned
* `-t, --start-time TEXT`: Retrieve functions starting after this timestamp (ISO 8601 format)
* `-e, --end-time TEXT`: Retrieve functions starting before this timestamp (ISO 8601 format)
* `-S, --status TEXT`: Retrieve functions with this status (PENDING, SUCCESS, ERROR, MAX_RECOVERY_ATTEMPTS_EXCEEDED, ENQUEUED, DELAYED, SUSPENDED, or CANCELLED)
* `-q, --queue-name TEXT`: Retrieve functions on this queue
* `-n, --name TEXT`: Retrieve functions with this name
* `-a, --application-name TEXT`: Retrieve functions owned by this application (functions owned by no application are always included)
* `-d, --sort-desc`: Sort the results in descending order (newest first)
* `-o, --offset INTEGER`: Offset for pagination
* `--schema TEXT`: The schema name for the DBOS system tables. Defaults to `dbos`.

**Output:**
A JSON-formatted list of [workflow statuses](./contexts#workflow-status).

## Application Management Commands

### dbos migrate

Create the DBOS system database and internal tables.
By default, a DBOS application automatically creates these on startup.
However, in production environments, a DBOS application may not run with sufficient privilege to create databases or tables.
In that case, this command can be run with a privileged user to create all DBOS database tables.

After creating the DBOS database tables with this command, a DBOS application can run with minimum permissions, requiring only access to the DBOS schema in the system database.
Use the `-r` flag to grant a role access to that schema.
Such an application should also be configured with [`run_migrations=False`](./configuration.md#database-connection-settings), so it never attempts to alter the schema and instead verifies at launch that this command has brought the system database up to date.
You can also run these migrations from code with [`DBOS.migrate`](./dbos-class.md#migrate).
This command does not migrate the tables used by [datasources](./datasources.md); use [`SQLAlchemyDatasource.migrate`](./datasources.md#sqlalchemydatasourcemigrate) for those.
On Postgres, if another process is migrating the system database and holds the migration lock for more than 30 seconds, this command fails without migrating; retry once the other migration finishes.

**Arguments:**

- `-s, --sys-db-url URL`: A connection string for your DBOS [system database](../../explanations/system-tables.md), in which DBOS stores its internal state. This command will create that database if it does not exist and create or update the DBOS system tables within it.
- `-r, --app-role`: The role with which you will run your DBOS app. This role is granted the minimum permissions needed to access the DBOS schema in your system database.
- `--schema TEXT`: The schema name for the DBOS system tables. Defaults to `dbos`.
- `--sharding`: Create or migrate a [sharded system database](../tutorials/sharding.md).
- `--print-migrations [all|NUMBER]`: Instead of running the migrations, print their SQL to standard output, either all of them (for a fresh database) or starting from a migration number (to upgrade an existing database). Postgres only.
- `--print-user-role`: Instead of executing them, print the SQL statements granting `--app-role` access to the DBOS system tables.

Use these last two flags to emit SQL you can apply yourself, for example if your database is managed by a DBA.
The output is only SQL and comments, but it contains `CREATE INDEX CONCURRENTLY` and `DROP INDEX CONCURRENTLY`, so it must run outside a transaction block.

```shell
dbos migrate --print-migrations all -s ${DBOS_SYSTEM_DATABASE_URL} > migrations.sql
dbos migrate --print-user-role -r my_app_role -s ${DBOS_SYSTEM_DATABASE_URL} > grants.sql
```

### dbos start

Start your DBOS application by executing the `start` command defined in [`dbos-config.yaml`](./configuration.md#dbos-configuration-file).
For example:

```yaml
runtimeConfig:
  start:
    - "fastapi run"
```

DBOS Cloud executes this command to start your app.

### dbos init

Initialize the local directory with a DBOS template application.

**Arguments:**
- `<application-name>`: The name of your application. If not specified, will be prompted for (the `dbos-toolbox` and `dbos-app-starter` templates instead default to the template name).
- `-t, --template TEXT`: Specify a template to use. ("dbos-toolbox", "dbos-app-starter", "dbos-db-starter")
- `--config, -c`: If this flag is set, only the `dbos-config.yaml` file is added from the template. Useful to add DBOS to an existing project.

### dbos reset

Reset your DBOS [system database](../../explanations/system-tables.md), deleting metadata about past workflows and steps.
This drops the entire system database (for SQLite, it deletes the database file), including any application data stored in that database; data in other databases is not affected.

**Arguments:**
* `--yes, -y`: Skip confirmation prompt.
- `-s, --sys-db-url URL`: Your DBOS system database URL.

### dbos rename-application

After renaming an application, transfer ownership of everything in the system database (workflows, steps, queues, schedules, and application versions) from its old name to its new name.
Equivalent to [`DBOSClient.rename_application`](./client.md#rename_application); see there for details.
Prints the number of rows transferred, by table.
**Stop the application being renamed before running this.**

**Arguments:**
- `-s, --sys-db-url URL`: Your DBOS system database URL.
- `-f, --from TEXT`: The application's previous name. Omit to only adopt rows owned by no application (requires `--adopt-unclaimed-rows`).
- `-t, --to TEXT`: The application that ends up owning the rows. Required.
- `--adopt-unclaimed-rows`: Also transfer rows owned by no application.
- `--batch-size INTEGER`: The number of workflows per batch when transferring completed workflows and steps [default: 10000]
- `--schema TEXT`: The schema name for the DBOS system tables. Defaults to `dbos`.
- `-y, --yes`: Skip confirmation prompt.
