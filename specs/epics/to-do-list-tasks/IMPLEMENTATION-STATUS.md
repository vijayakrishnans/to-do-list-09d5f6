# to-do-list-tasks (TS) — implementation status

As-built ≠ intent. This file records what actually shipped, and every place the
code departed from `design.md`. It is filled in as each task lands, in the pull
request that lands it.

| Task | State | PR |
|---|---|---|
| TS-0 — Tasks, written down | Shipped | #2 |
| TS-1 — Add a task | In review | #4 |
| TS-2 — Mark a task done | Not started | |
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

## Notes

- TS-1 was checked on a running app, not only in tests. The page was served by a
  local `next dev` against the local D1, the add action was posted to it with
  `buy milk`, and the task appeared in the list with the count it publishes
  (`data-todos`) risen by one. A second request — the refresh the task is about
  — still read the task. The same action posted with a box holding only spaces
  answered `{added:false}`, wrote no row and left the count where it was. What
  is read rather than run is the box emptying itself: that happens in the
  browser, and nothing here exercises a real one. The tests hold what the reset
  is built on — that the action answers `{added:true}` for a task and
  `{added:false}` for an empty box, and that the form's button is visible and
  the form sits above the list — so the branch that clears the field is the one
  line of TS-1 covered by review rather than by a test.
- TS-0's row above was corrected in this pull request. It read "Not started"
  because that file was written in the very pull request that landed TS-0 (#2),
  before it merged.
- TS-1 changes no schema and no deploy: `packages/db`, `infra/` and `intent.yaml`
  are untouched, and the list's `data-todos` marker — what every deploy's smoke
  check greps for — is exactly as it was.
- TS-2 through TS-4 have not been built.
