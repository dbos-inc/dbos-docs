---
sidebar_position: 70
title: Permissions and API Keys
description: Control who can view and manage DBOS applications and workflows with role-based access control (RBAC), custom roles, and scoped API keys in DBOS Conductor.
---

DBOS Conductor controls access to your organization's applications, workflows, and settings using **role-based access control (RBAC)** for users and **scoped API keys** for applications and automation.
This page describes the permission model, the built-in and custom roles, and how to create and manage API keys.

You manage permissions and API keys from the [DBOS Console](https://console.dbos.dev).

## Permissions

Every action in Conductor, like viewing a workflow, registering an application, or creating an API key, requires a specific permission.

| Permission | Grants the ability to |
| --- | --- |
| `organization.read` | View organization details, members, and roles. |
| `organization.write` | Manage the organization: rename it, add and remove members, create and assign roles, manage billing.
| `application.read` | View applications and their workflows, queues, schedules, executors, and alerting rules. |
| `application.write` | Register, update, and delete applications; manage workflows (cancel, resume, fork, delete, import); and manage schedules and alerting rules. |
| `metric.read` | Read application metrics, including the [Prometheus-compatible metrics endpoint](./metrics.md). |
| `token.read` | List API keys. |
| `token.write` | Create and revoke API keys. |
| `websocket.connect` | For an API key, connect a running application executor to Conductor over its websocket. |

## Roles

A **role** is a named set of permissions.
Each member of an organization is assigned exactly one role, which determines everything they can do in that organization.

### Built-in roles

Every organization has two built-in roles:

| Permission | Organization Member | Organization Admin |
| --- | :---: | :---: |
| `organization.read` | ✅ | ✅ |
| `organization.write` | | ✅ |
| `application.read` | ✅ | ✅ |
| `application.write` | ✅ | ✅ |
| `metric.read` | ✅ | ✅ |
| `token.read` | ✅ | ✅ |
| `token.write` | ✅ | ✅ |
| `websocket.connect` | ✅ | ✅ |

- **Organization Admin** holds every permission. Admins can manage the organization and its members and roles, in addition to managing applications, API keys, and metrics.
- **Organization Member** holds every permission *except* `organization.write`. Members can manage applications, workflows, and API keys and view metrics, but cannot change organization settings, manage members, or manage roles.

Built-in roles are shared by every organization. They cannot be deleted or renamed.

### Custom roles

:::info
Custom roles require at least a [DBOS Teams](https://www.dbos.dev/dbos-pricing) plan.
:::

Organization admins can create **custom roles** with any combination of permissions.
This is useful for granting narrower access than the built-in roles; for example, a read-only role that can view applications and metrics but not modify them.
You can manage custom roles from the [organization settings](https://console.dbos.dev/settings/organization) page in the console.


### Assigning roles to members

Organization admins manage members and their roles from the [organization settings](https://console.dbos.dev/settings/organization) page in the console:

- **Change a member's role** to any role whose permissions the admin also holds.
- **Remove a member** from the organization.

Changing a member's role replaces their previous role. A member always has exactly one role at a time.

## API keys

An **API key** authenticates a non-human caller.
API keys are used by running DBOS applications connecting to Conductor, but can also be used by scripts and CI/CD automation that call the Conductor API.
Any valid API key in your organization also unlocks the features in [DBOS Enterprise Extensions](../enterprise-extensions.md) included in your plan, regardless of its permissions or application scope, so applications using the extensions need no separate key.
Like a role, every API key carries a set of permissions.
They can also be scoped to specific applications or workspaces.

API keys do not expire, but can be revoked at any time.
A key can be renamed after creation without changing its secret, from the console, with [`dbosctl api-key rename`](./reference/dbosctl.md#dbosctl-api-key-rename), or through the [Conductor API](./reference/conductor-api.md#roles-permissions-and-api-keys).

### Permissions and application scope

An API key has two independent restrictions:

- **Permissions** — the set of capabilities the key grants, drawn from the same [permission catalog](#permissions) as roles.
- **Application scope** limits which applications the key reaches, to one of:
  - *All applications* in the organization (org-wide).
  - A specific list of applications.
  - The applications in a specific list of [workspaces](./reference/dbosctl.md#workspace-commands), including applications moved into those workspaces later. A workspace-scoped key can hold only the `application.read`, `application.write`, `metric.read`, and `websocket.connect` permissions.

  A scoped key is rejected on any request targeting an application outside its scope, even if it holds the required permission.

For example, an API key with only `application.read` scoped to a single application can read that application's workflows and nothing else.

Because a workspace-scoped key follows the workspace rather than the application, [moving an application](./reference/dbosctl.md#dbosctl-app-move) to another workspace changes which keys reach it: keys scoped to its old workspace stop covering it, so executors connecting with them may fail to reconnect, while keys scoped to the application itself keep their access.
Deleting a workspace revokes any key that is left with no access.

### Using an API key

Supply the key to your DBOS application to connect it to Conductor, as described in [Connecting to Conductor](./overview.md#connecting-to-conductor).

A DBOS Client can also use a key to [reach an application through Conductor](./overview.md#connecting-a-dbos-client-through-conductor); the key needs the `application.read` and `application.write` permissions on that application.

You can also use an API key to authenticate HTTP calls to the Conductor API (for example the [metrics endpoint](./metrics.md)), passing the key as a bearer token:

```
Authorization: Bearer dbos_...
```