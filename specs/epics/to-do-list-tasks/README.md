# Epic: to-do-list-tasks (TS) — Tasks

**The page can list tasks and take them away, but it cannot yet hold a list: the
box that adds a task sits below the list with its button out of sight, a task
cannot be ticked off, so nothing tells you what is left to do. This epic makes
the list behave — type a task, tick it off, delete it — on the one page the
product already has, with nothing added but what a to-do list is for.**

It is for one person with a handful of things to get through, who opens the page
on a phone and wants to know what is left. When this epic ships they can add a
task and watch it appear, mark it done and see it stay done when they come
back, and clear what they no longer need — all on one page, with no account to
make, no second screen to open, and no new thing to learn.

The product itself already exists: the list, the form, the server actions, the
`todos` table on Cloudflare D1 and the deploy that migrates it all landed in
`BASE-1`. This epic is what turns that skeleton into the thing it was built to
be.

## Status

| Field | Value |
|-------|-------|
| Status | Approved — the plan was approved; this doc set lands with TS-0 |
| Cluster | **TS** (TS-0–TS-4) |
| Owner(s) | `apps/web` (the page, the form, the list, the actions) · `packages/db` + `infra/db-migrate` (the schema) · `tests/web` (the tests) |
| Builds on | `BASE-1` — the whole product from the turso-starter baseline (pull request #1): Next.js on Cloudflare Workers + Static Assets, the todos in Cloudflare D1 |
| Changes | Adds the add, done and delete behaviours to the existing page and one column to the existing table. Touches no other component, adds no page, no route and no account. |
| Decisions locked | (1) One page, rendered fresh from the database on every request. (2) "Done" is a column on the task's own row, added by a migration. (3) Every gesture is a form posted to a server action — the list is never client-side state. |
| Gate | TS-0 changes no behaviour (documents and contracts only). TS-1 is the first thing you can see change; TS-4 changes no behaviour at all. |
| Shipped as | |

## Read order

1. `design.md` — what exists today, the model, and the decisions behind each part
2. `implementation-plan.md` — the five tasks in order, and what "done" means for each
3. `risks-and-open-questions.md` — what could go wrong, and what was decided
4. `IMPLEMENTATION-STATUS.md` — what actually shipped (kept distinct from intent)

## The milestone

Every task in this epic sits in the epic's one milestone, **Tasks**
(`mls_9S2M4G8N`). The epic also carries an empty **Changes** milestone: work
found along the way that belongs in a task of its own is created there and left
for the person to schedule.

## Tasks at a glance

| Task | What it lands | Done when |
|------|---------------|-----------|
| TS-0 — Tasks, written down | this doc set and the contract for each task | the five documents are in the repository, the five contracts are in `tasks/`, and each document is attached to the plan |
| TS-1 — Add a task | a task you type appears in the list and is still there when you come back | typed and added, it shows on the page; it survives a refresh; an empty box adds nothing |
| TS-2 — Mark a task done | a checkbox on each task, and the done mark is remembered | ticking marks it done; it stays done after a refresh; unticking clears it and it stays cleared |
| TS-3 — Delete a task | a delete control on each task | deleting removes it; it stays gone after a refresh; the other tasks are untouched |
| TS-4 — Use it on a phone | one page that is comfortable in your hand | one page, no sideways scrolling at phone width, and adding, ticking and deleting all work there |

Each task is one pull request. They land in the order above; TS-1 is the first
you can see.
