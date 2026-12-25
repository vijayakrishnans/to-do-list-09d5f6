# to-do-list-tasks (TS) — implementation status

As-built ≠ intent. This file records what actually shipped, and every place the
code departed from `design.md`. It is filled in as each task lands, in the pull
request that lands it.

| Task | State | PR |
|---|---|---|
| TS-0 — Tasks, written down | Shipped | #2 |
| TS-1 — Add a task | Shipped | #4 |
| TS-2 — Mark a task done | Shipped | #5 |
| TS-3 — Delete a task | Shipped | #6 |
| TS-4 — Use it on a phone | Shipped | #7 |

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

**The delete control is the size TS-4 was going to make it.** `design.md` §8
gives TS-4 the job of giving the checkbox and the delete control a tap area of
at least 44×44 CSS pixels, and the plan has TS-4 sizing "the controls TS-1 and
TS-3 place". TS-3's own entry in the plan asks it to size the delete control to
be pressed, so the two tasks overlap here, and the delete control now carries
that target: a square of Tailwind's `h-11 w-11` (2.75rem), with clearance
(`pl-3`) between the task's words and the control, and `shrink-0` so a long task
cannot squeeze the target toward its text. Said from the other side: the control
used to be `p-1 text-3xl`, where the 30px × *was* the target; the box is now
larger and the glyph inside it smaller. TS-4's own done-when list still holds
and is still TS-4's to prove — the checkbox's 44×44, the page's padding at phone
width, and 320px — but if TS-4's diff turns out smaller than the plan implies,
this is why.

**The delete control is named, and the × is no longer the only thing read.**
`design.md` says nothing about what a screen reader reads on a row. The tick
already carried an `aria-label` naming its task; the delete carried the ×
character and nothing else, so the one control on the page that destroys
something was the one that did not say what it destroys. The control now reads
`Delete "…"` with the task's own words — a name a test can assert without
reading a glyph.

**The tick's 44×44 is a label around the box, not the box.** `design.md` §8
gives the checkbox a tap area of at least 44×44 CSS pixels and does not say
whether that is the size of the control or the size of the thing you press. It
is the thing you press: the `<input>` stays `h-5 w-5`, and a `<label>` of
`h-11 w-11` (2.75rem) wraps it, so the box a person sees stays the size of a
box and the target a thumb lands on is the whole square. Pressing anywhere in
the label toggles the checkbox, which is what submits the row's form, so the
gesture is unchanged — but a reader looking for `44` on the input itself will
not find it, which is why this is written down.

**The add box is sized too.** `design.md` §8 lists the checkbox and the delete
control; the brief and `implementation-plan.md` both say the add box is part of
what has to be tappable, so the input and the Add button are each 44 CSS pixels
tall as well. This is the one place TS-4 does more than the design's own list.

**A long task could have made the page scroll sideways.** `design.md` §8 asks
TS-4 to make "the page does not scroll sideways at phone width" true and names
only the padding and the tap targets. The row is where it would have failed: a
flex item is as wide as its content unless it is told otherwise, so a task that
is one unbroken word — a URL, a filename — would have been as wide as that word
and taken the page with it, at any padding. The row's tick form is now `min-w-0
flex-1` and the task's words are `min-w-0 break-words`. Nothing in the done-when
list would have caught this, because the tasks that were tried were short.

**The padding is trimmed, not kept and not removed.** `design.md` §8 says TS-4
"keeps the side padding so nothing touches the edge" and
`implementation-plan.md` says the side padding is trimmed at phone width. Both
hold: it goes from `px-6` (1.5rem) to `px-4` (1rem) below the `sm` breakpoint,
and never to nothing. The page's `py-32` becomes `py-8` at the same breakpoint,
and comes back at `sm`.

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
- TS-2's row was corrected in this pull request — TS-3's, #6 — from "In review"
  to "Shipped": #5 merged as `72c4a6f`.
- TS-3 was checked on a running app, not only in tests. The local D1 held three
  tasks; the second one's own delete form was posted against the running
  `next dev` as the browser posts it — multipart, carrying the form's
  `$ACTION_ID_…` field and `id=5` — and the render that followed read
  `data-todos="2"` with "buy milk" and "call mum" in place and in that order,
  "call mum" still ticked and struck through. Two further refreshes read the
  same. What is read rather than run is the CSS the control now carries: nothing
  here lays out a real browser, so the 44×44 is asserted as the classes that set
  it, exactly as TS-2 asserted the tick's `line-through`, and the resting size
  of the × inside it is not measured. The delete *action* was already correct
  before this task — it posts the task's id and names one row — so TS-3's code
  change is the control, not the query.
- TS-3 changes no schema and no deploy: `packages/db`, `infra/` and `intent.yaml`
  were untouched by it. The list's `data-todos` marker is exactly as it was.
- TS-3's row was corrected in this pull request — TS-4's — from "In review" to
  "Shipped": #6 merged as `a1eaa97`.
- TS-4 was checked on a running app, not only in tests. The page was served by
  the preview's own `next dev` against the local D1, holding three tasks, and
  the markup it handed the browser was read back: every row's tick inside a
  `h-11 w-11` label, the words in a `min-w-0 break-words` span, the delete still
  `h-11 w-11`, the add box and its button 44 pixels tall. Each gesture was then
  posted as the browser posts it — a multipart form post carrying the form's
  `$ACTION_ID_…` field and the fields the control posts — and the render that
  followed was read: the add took the count from 3 to 4 with the new task in the
  list; ticking "call mum" struck it through and unticking it cleared the mark;
  deleting "buy milk" took 4 to 3 with the other three rows in place, in order,
  and their marks intact. A further read showed the same.
- **What is read rather than run.** Nothing here lays out a real browser, so
  "at phone width the page does not scroll sideways" is asserted as the widths
  and the classes that produce them — as TS-2 asserted the tick's
  `line-through` and TS-3 the delete's 44×44 — and is not measured on a rendered
  page. What was read, rather than reasoned about, is the served stylesheet: the
  utilities the layout leans on are all in it, at the values claimed
  (`h-11`/`w-11` 2.75rem, `min-w-0` `min-width: 0`, `break-words`
  `overflow-wrap: break-word`, `flex-1`, `shrink-0`, `px-4` 1rem and `py-8`
  2rem, with `sm:px-6` 1.5rem, `sm:py-32` 8rem and `sm:space-y-12` inside
  `@media (min-width: 640px)`) — a mistyped class would have been in the markup
  and in no stylesheet. The served HTML also carries
  `width=device-width, initial-scale=1`; without it a phone would lay the page
  out at 980 pixels and the question would not arise.
- **The gestures at phone width.** The page renders one markup for every width:
  no component reads the viewport, no media query hides a control, and
  `tests/web/src/phone-layout.test.tsx` asserts that. So the add box, the tick
  and the delete are the same three gestures on a phone as on a desktop, and
  TS-4 changes no action and no form body — what TS-1, TS-2 and TS-3 each proved
  about their gesture still holds, at any width.
- **One thing considered and left.** The add box still takes focus on load
  (`autoFocus`), which on a phone opens the keyboard over the list before anyone
  has read it. `implementation-plan.md` says TS-4 changes no behaviour and its
  done-when list asks for nothing about this, so it is left as it is and written
  down here rather than changed quietly.
- TS-4 changes no schema and no deploy: `packages/db`, `infra/` and `intent.yaml`
  were untouched by it. The list's `data-todos` marker is exactly as it was —
  read back as `data-todos="3"` and `data-todos="4"` on the running page during
  this check.
- TS-4 is the milestone's last task, so this pull request is the one that closes
  **Tasks**. Its row above is the one row in this file that says "Shipped" while
  its own pull request is still open: the four above it were set to "In review"
  by their own pull request and corrected by the next one, and TS-4 has no next
  one — left to be corrected by nobody, the record of a shipped task would have
  read "In review" for good. The row is written as the pull request that carries
  it lands, which is this one.
