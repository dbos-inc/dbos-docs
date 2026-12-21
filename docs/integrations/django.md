---
sidebar_position: 50
title: Django
description: Add durable workflows and reliable background jobs to an existing Django application with DBOS, including how to make views and Django ORM calls recoverable.
---

# DBOS + Django

This guide shows you how to add DBOS durable workflows to your existing Django application to make it resilient to any failure.

:::info
The guide is bootstrapped from the Django [quickstart](https://docs.djangoproject.com/en/5.2/intro/tutorial01/).

See its source code on [GitHub](https://github.com/dbos-inc/dbos-demo-apps/tree/main/python/dbos-django-starter).
:::

## Installation and Requirements

Install DBOS Python with:
```shell
pip install dbos
```

## Configuring and Launching DBOS

In your Django application `AppConfig`, configure and launch DBOS inside the `ready` method:

```python  title="polls/apps.py"
import os
from django.apps import AppConfig
from dbos import DBOS, DBOSConfig

class PollsConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'polls'

    def ready(self):
        dbos_config: DBOSConfig = {
            "name": "django-app",
            "application_version": "0.1.0",
            "system_database_url": os.environ.get("DBOS_SYSTEM_DATABASE_URL"),
        }
        DBOS(config=dbos_config)
        DBOS.launch()
        return super().ready()
```

:::tip
If you're starting your Django app with `python manage.py runserver`, we recommend setting the `--noreload` flag during development to avoid repeatedly relaunching DBOS.
:::

## Making Your Views Reliable

Once you've configured DBOS, you can add durable workflows to your application.
They're just ordinary Python functions you can call from your services or views!

For example, here's a simple `callWorkflow` view that invokes a workflow of two steps:

```python title="polls/views.py"
def callWorkflow(request, a, b):
    return JsonResponse(workflow(a, b))

@DBOS.step()
def step_one(a):
    print("Step one completed!", a)

@DBOS.step()
def step_two(b):
    print("Step two completed!", b)

@DBOS.workflow()
def workflow(a, b):
    step_one(a)
    step_two(b)
    return {"result": "success"}
```

## Using the Django ORM

You can use the Django ORM in your steps like anywhere else in your application.
However, Django only cleans up its database connections at the start and end of each request.
DBOS often runs workflows outside any request, for example in the background, from a queue, or during recovery.
In those threads, Django never closes its connections, so if one breaks (for example, if your database restarts), every later step on that thread fails.

To avoid this, call Django's [`close_old_connections`](https://docs.djangoproject.com/en/stable/ref/databases/#persistent-connections) at the start and end of every step that uses the ORM, as Django does for each request.
The simplest way is with a decorator, placed below `@DBOS.step()`:

```python title="polls/views.py"
import functools
from django.db import close_old_connections

def close_db_connections(func):
    @functools.wraps(func)
    def wrapper(*args, **kwargs):
        close_old_connections()
        try:
            return func(*args, **kwargs)
        finally:
            close_old_connections()
    return wrapper

@DBOS.step()
@close_db_connections
def count_questions():
    return Question.objects.count()
```
