---
sidebar_position: 5
title: Durable Scouts
description: Build always-on AI agents that watch Hacker News for you, using DBOS durable objects to store each agent's state and run its methods as durable workflows.
---

This example shows how to use [durable objects](../tutorials/durable-objects.md) to build **always-on AI agents**.

A scout is an agent that watches Hacker News for you.
You tell it a topic, and it periodically searches Hacker News, reads the discussions of relevant new posts, and reports what it found.
You can chat with a scout to ask about what it's finding or to change what it looks for.

Because scouts run indefinitely and need to remember what they've found, each scout is a durable object: its state is stored in Postgres, and its methods are durable workflows, so if a scout is interrupted, it recovers from its last completed step.

All source code is [available on GitHub](https://github.com/dbos-inc/dbos-demo-apps/tree/main/python/scouts).

<img src={require('@site/static/img/examples/scouts.png').default} alt="A scout's reports on AI agents, with a chat message asking it to skip product launches" width="800" className="custom-img"/>

## The Scout Object

A scout is a [durable object](../tutorials/durable-objects.md#defining-a-durable-object) with six workflow methods:

```python
@DBOS.durable_object("Scout")
class Scout(DurableObject):

    @DBOS.workflow()
    def start(self, interest: str, schedule: Schedule, now: datetime) -> None:
        """Set up a new scout and begin finding stories."""

    @DBOS.workflow()
    def find_stories(
        self, scheduled_at: datetime, context: Any
    ) -> Optional[dict[str, int]]:
        """Look for new stories. Reads state but leaves changing it to file_report."""

    @DBOS.workflow()
    def file_report(
        self, checked_at: datetime, stories: list[Story], entries: list[Entry]
    ) -> int:
        """Save what a check found. Returns how many stories were reported."""

    @DBOS.workflow()
    def on_message(self, text: str, now: datetime) -> None:
        """Reply to the user and update the brief if they ask."""

    @DBOS.workflow()
    def edit(self, brief: Brief, schedule: Schedule) -> None:
        """Change the brief or the schedule."""

    @DBOS.workflow()
    def delete(self) -> None:
        """Stop everything this scout does and forget everything it knows."""
```

Each scout's [state](../tutorials/durable-objects.md#durable-object-state) holds everything it knows: its brief (what to look for and which searches to run), its schedule, the stories it has already seen, and its messages (reports and chat).
Each scout is addressed by an object ID, so the API server gets a scout with `Scout.ref(scout_id)`.

## Creating a Scout

When you create a scout, the API server picks a new object ID and calls the scout's `start` method:

```python
@app.post("/api/scouts")
def create_scout(body: NewScout) -> dict[str, str]:
    scout = Scout.ref(str(uuid.uuid4()))
    created_at = now()
    send(scout.start, body.interest, body.schedule.model_dump(), created_at)
    ...
```

`start` saves the scout's brief and schedule to its state, uses an LLM to plan searches for your topic, creates the schedule on which the scout checks for new stories, and runs a first check right away:

```python
@DBOS.workflow()
def start(self, interest: str, schedule: Schedule, now: datetime) -> None:
    """Set up a new scout and begin finding stories."""
    ScoutIndex.add(self.object_id, now)
    # Start from the user's own words, so the scout works even if planning fails
    brief = Brief(name="New scout", interest=interest, skip=[], queries=[interest])
    self.state.set_many({"brief": brief, "schedule": schedule})
    self._create_schedule(schedule)
    self.state.set("brief", plan_brief(interest))
    find_stories_now(self, now)
```

## One Message at a Time

Several methods may try to change a scout's state at once, for example when you send it a chat message while it's filing a report.
To keep each scout's state consistent, every method that changes it goes through the scout's [mailbox](../tutorials/durable-objects.md#processing-one-message-at-a-time): a queue partitioned on the scout's ID with a concurrency of one per partition.
Each scout's methods run one at a time, while different scouts run in parallel:

```python
# Methods that change a scout's state run in its mailbox, one at a time
MAILBOX = "scout-mailbox"

def register_queues() -> None:
    # Each partition is one scout, so each scout does one thing at a time on each queue
    DBOS.register_queue(MAILBOX, partition_concurrency=1, polling_interval_sec=0.1)
    DBOS.register_queue(RESEARCH, partition_concurrency=1, worker_concurrency=5)

def send(method: Any, *args: Any) -> WorkflowHandle[Any]:
    """Put a method call in its scout's mailbox."""
    with SetEnqueueOptions(queue_partition_key=method.__self__.object_id):
        return DBOS.enqueue_workflow(MAILBOX, method, *args)
```

## Finding Stories on a Schedule

Each scout checks for new stories on its own cron schedule, which `start` creates by [scheduling](../tutorials/durable-objects.md#scheduling-and-debouncing) the scout's `find_stories` method.
The schedule enqueues each check on a separate research queue, also partitioned on the scout's ID:

```python
def _create_schedule(self, schedule: Schedule) -> None:
    DBOS.create_schedule(
        schedule_name=self.schedule_name,
        workflow_fn=self.find_stories,
        schedule=CRONS[schedule["frequency"]].format(hour=schedule["hour"]),
        cron_timezone=schedule["timezone"],
        queue_name=RESEARCH,
        queue_partition_key=self.object_id,
    )
```

Checks are slow (they search Hacker News, read comment threads, and call an LLM), so they run on the research queue instead of in the mailbox, where they would hold up chat.
To keep the mailbox the only place where state changes, `find_stories` only reads the scout's state.
When it's done, it sends its findings to the scout's `file_report` method through the mailbox:

```python
@DBOS.workflow()
def find_stories(
    self, scheduled_at: datetime, context: Any
) -> Optional[dict[str, int]]:
    """Look for new stories. Reads state but leaves changing it to file_report."""
    now = scheduled_at.astimezone(timezone.utc)
    me = self.state.get_many(["brief", "last_checked"])
    if "brief" not in me:
        return None  # this scout was deleted
    brief: Brief = me["brief"]
    stories = search_stories(
        brief["queries"], window_start(me.get("last_checked"), now)
    )
    seen = seen_ids(self.state.get_many(seen_keys(stories)))
    fresh = [s for s in stories if s["id"] not in seen][:MAX_JUDGED]
    picks = pick_stories(brief, fresh) if fresh else []
    entries = [write_entry(brief, s, read_comments(s["id"])) for s in picks]
    send(self.file_report, now, fresh, entries)
    return {"looked_at": len(fresh), "sent": len(entries)}
```

`file_report` saves the report and marks its stories as seen with a single `set_many`, which writes all its keys in one transaction, so a crash can never make a scout repeat a story or lose one.

You can also ask a scout to check right away.
That enqueues `find_stories` with a [deduplication ID](../tutorials/queue-tutorial.md#singleton-workflows), so if a check is already waiting or running, you get that check instead of starting another:

```python
def find_stories_now(scout: "Scout", now: datetime) -> WorkflowHandle[Any]:
    """Find stories now. If a requested search is already waiting or running, return it."""
    with SetEnqueueOptions(
        queue_partition_key=scout.object_id,
        deduplication_id=f"find_stories:{scout.object_id}",
        duplication_policy="return-existing",
    ):
        return DBOS.enqueue_workflow(RESEARCH, scout.find_stories, now, None)
```

## Chatting with a Scout

When you send a scout a message, the API server puts a call to its `on_message` method in the scout's mailbox.
`on_message` saves your message, asks an LLM for a reply (and a possibly updated brief, if you asked the scout to change what it looks for), and saves both:

```python
@DBOS.workflow()
def on_message(self, text: str, now: datetime) -> None:
    """Reply to the user and update the brief if they ask."""
    me = self.state.get_many(["brief", "message_count"])
    if "brief" not in me:
        return
    count = me.get("message_count", 0)
    question = {"id": DBOS.workflow_id, "kind": "you", "text": text, "at": now}
    self.state.set_many(message_updates(count, question))
    try:
        reply, brief = self.think(count + 1)
    except Exception as e:
        DBOS.logger.error(f"Scout {self.object_id} could not reply: {e}")
        reply = "Sorry, I couldn't come up with a reply. Please try again."
        brief = me["brief"]
    answer = {
        "id": f"{DBOS.workflow_id}-reply",
        "kind": "scout",
        "text": reply,
        "at": now,
    }
    self.state.set_many({**message_updates(count + 1, answer), "brief": brief})
```

The LLM call happens in the `think` step, which reads the recent chat history from the scout's state.
Reading state from a step, rather than from the workflow, means the history isn't checkpointed, so it isn't copied into every chat workflow:

```python
@DBOS.step(retries_allowed=True)
def think(self, message_count: int) -> tuple[str, Brief]:
    # State read inside a step isn't checkpointed, so chat history
    # doesn't get copied into every workflow that uses it
    turns = [to_turn(m) for m in self.messages(message_count, CHAT_HISTORY)]
    return llm.chat(self.state.get("brief"), self.state.get("schedule"), turns)
```

## Showing What a Scout Is Doing

Because a scout's methods are workflows, DBOS already knows what each scout is doing.
To show it, the API server [lists the scout's workflows](../tutorials/durable-objects.md#finding-an-objects-workflows), filtering by the scout's object name and ID:

```python
active = DBOS.list_workflows(
    object_name=scout.object_name,
    object_id=scout.object_id,
    status=["ENQUEUED", "PENDING"],
    load_input=False,
    load_output=False,
)
```

The app uses the same approach to show the outcome of the scout's most recent check.

## Deleting a Scout

To [delete a scout](../tutorials/durable-objects.md#deleting-an-object), its `delete` method removes its schedule, cancels any of its workflows that haven't started yet, and clears its state:

```python
@DBOS.workflow()
def delete(self) -> None:
    """Stop everything this scout does and forget everything it knows."""
    DBOS.delete_schedule(self.schedule_name)
    for waiting in DBOS.list_workflows(
        object_name=self.object_name,
        object_id=self.object_id,
        status=["ENQUEUED", "DELAYED"],
    ):
        DBOS.cancel_workflow(waiting.workflow_id)
    self.state.clear_all()
    ScoutIndex.remove(self.object_id)
```

## Try it Yourself

You need [uv](https://docs.astral.sh/uv/), [Node.js](https://nodejs.org/), and an [OpenAI API key](https://platform.openai.com/api-keys).

Clone the source code and enter the app directory:

```shell
git clone https://github.com/dbos-inc/dbos-demo-apps.git
cd dbos-demo-apps/python/scouts
```

Set your OpenAI API key:

```shell
export OPENAI_API_KEY=<your-api-key>
```

Then launch the backend and frontend:

```shell
./launch_app.sh
```

Visit [http://localhost:5173](http://localhost:5173) to create your first scout.
By default, the app stores its state in SQLite.
To use Postgres instead, set `DBOS_SYSTEM_DATABASE_URL` to a Postgres connection string before launching.
