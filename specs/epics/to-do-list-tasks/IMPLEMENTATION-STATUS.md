# to-do-list-tasks (TS) — implementation status

As-built ≠ intent. This file records what actually shipped, and every place the
code departed from `design.md`. It is filled in as each task lands, in the pull
request that lands it.

| Task | State | PR |
|---|---|---|
| TS-0 — Tasks, written down | Shipped | #2 |
| TS-1 — Add a task | Shipped | #4 |
| TS-2 — Mark a task done | In review | #5 |
| TS-3 — Delete a task | Not started | |
| TS-4 — Use it on a phone | Not started | |

## Departures from the design

**The description is trimmed before it is stored.** `design.md` §6 makes
`addTodo` refuse a description that is empty or only spaces. The rule is
implemented by trimming the posted text first and storing the trimmed text: a
box holding only spaces is empty and adds nothing, and a box holding
`"  buy milk  "` stores `buy milk`. The design did not say what happens to the
spaces around a task's words, so this is a choice it left open rather than a
change of behaviour — recorded here because the words in the database are no
longer byte-for-byte the words that were typed.

**The add form needs the page's JavaScript.** `design.md` §5 gives "the controls
work before the page has finished hydrating" as one reason every gesture is a
form posted to a server action, and §7 puts the emptying of the box in the
action's handler. The two cannot both hold: a handler that empties the box is a
client function, and a client function is not a server action, so the browser
submits this one form through React once the page has hydrated. The rendered
markup says so itself — the form's `action` is React's
`javascript:throw new Error('React form unexpectedly submitted.')` — and a post
made without JavaScript adds nothing (checked against the running app, not
reasoned about). This is how the add form already behaved before TS-1: the
baseline form had the same shape. TS-1 keeps it, because emptying the box is
what the task is for, and the task's own done-when list asks for nothing that
the no-JavaScript path would give.

**A types package joined `tests/web`.** Asserting the rendered add box means
rendering a client component on the server, which needs `react-dom`'s types:
`@types/react-dom` at the same range `apps/web` already uses, and three lines of
`pnpm-lock.yaml`, are the whole of it. No runtime dependency changed, and
nothing in `apps/web`'s or `packages/db`'s dependencies moved.

**The tick submits itself from the page's JavaScript.** `design.md` §5 gives
"the controls work before the page has finished hydrating" as a reason every
gesture is a form posted to a server action. The tick's form *is* a real form:
what the browser is handed is `action="" method="POST"
encType="multipart/form-data"` with Next's `$ACTION_ID_…` field, so the post is
the plain form post the design describes, and it is the one gesture on the page
whose markup would work with JavaScript switched off. But a checkbox does not
submit a form when it changes, and the design puts no second control in the row
to press, so the form is submitted from the box's change handler — and before
the page has hydrated, the box can be moved and not posted. This is the same
shape TS-1 recorded for the add form, and for the same reason: the gesture the
task asks for is not one the browser performs by itself.

**The local migration helper now keeps a ledger.** `design.md` §3 says the
column arrives as a migration, and stops there. `tooling/migrations/local.mjs`
applied every migration file on every run and relied on each being idempotent
(`IF NOT EXISTS`). `020_todos_done` is an `ALTER TABLE ... ADD COLUMN`, and
SQLite has no `ADD COLUMN IF NOT EXISTS`, so re-applying it is an error rather
than a no-op — and because the helper stopped at the first failure, that error
would have skipped every migration written after it, on every machine that had
already migrated. It now records what it applied in the same
`_migrations_applied` table the deployed runner uses, and skips it next time.
The deployed path is unchanged: `db-migrate` has always kept that ledger.
`README.md` and `ai/context/operations.md` both said a migration is idempotent
on its own; both now say the ledger is what makes it apply once.

**A row is keyed by its id, not by its position.** `design.md` does not mention
keys. A row's checkbox holds its own tick in the DOM, so with `key={index}`
deleting the row above would hand the surviving row the DOM node that used to
carry someone else's mark, and the page would show a tick the database does not
have. Nothing in the done-when list would have caught it.

## Notes

- TS-2 was checked on a running app, not only in tests. The page was served by a
  local `next dev` against the local D1: a task was added by posting the add
  action, the tick's form was then posted with the body a ticked checkbox posts
  (`id` and `done=1`), and the next render read the row back as ticked — the
  checkbox `checked`, the words struck through, and the box's own label now
  offering "as not done". The same form posted with no `done` at all — the body
  an unticked box posts — cleared it, and a further read was still clear. What
  is read rather than run is the change handler that submits the form when the
  box changes: nothing here drives a real browser, so that line is covered by
  review, as TS-1's box-emptying line is. The form it submits is the one the
  server rendered, and the post was made against the running server.
- TS-2 is the task that changes the schema, so it is the one that changes the
  deploy: `packages/db` gains a migration, and a merge to `main` converges
  cloudflare-d1 → db-migrate → web per environment, so the column exists before
  the Worker that writes it. The column is additive with a default, so a Worker
  built before it keeps working against a migrated database, and every row
  already stored reads as "not done" with no backfill. The list's `data-todos`
  marker — what every deploy's smoke check greps for — is exactly as it was.
- TS-1's row above was corrected in this pull request, from "In review" to
  "Shipped": #4 merged as `a9d5d75`. TS-0's row was corrected the same way, one
  pull request earlier, in TS-1's.
- TS-1 changes no schema and no deploy: `packages/db`, `infra/` and `intent.yaml`
  were untouched by it.
- TS-3 and TS-4 have not been built.
