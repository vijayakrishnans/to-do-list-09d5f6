# to-do-list-tasks — risks and open questions

Each entry is a letter, a title and a state: **RISK** (open, with a mitigation),
**RESOLVED** (decided; what and why), **ACCEPTED** (a cost carried knowingly),
**SETTLED** (decided for now; revisit on a stated trigger).

## TS-A — A build that writes `done` before the database has the column (RISK, mitigated)

TS-2 adds a column the page then writes. A Worker deployed against a database
that has not been migrated would fail on its first tick — the one way this epic
can take the running site down.

The deploy order already prevents it: the site declares `db-migrate` and
`cloudflare-d1` as dependencies in `enforced` mode, so a merge to `main`
converges cloudflare-d1 → db-migrate → web, per environment, and the migration
is applied before the build that uses it exists. The column is also additive
with a default, so a Worker built before this epic keeps working against a
migrated database. What is left is the ordinary hazard that an applied migration
cannot be edited — only added to: a mistake in `020_todos_done` is corrected by
a third migration, not by a rewrite. That is why TS-2 is the only task that
touches the schema, and why nothing after it needs to.

## TS-B — The deploy's smoke check reads the list's own marker (RISK, mitigated)

Every deploy greps the live page for `data-todos="N"`. It is the only check that
proves the Worker reached its database, so losing that attribute would not break
the site — it would break the alarm that says the site works, and every deploy
would look failed.

The attribute stays on the list element through all four tasks, and the tests in
`tests/web` assert it, so the marker is held by something that runs on every
pull request rather than by memory. `design.md` §9 says the same thing where the
person building TS-1 will read it.

## TS-C — "An empty box adds nothing" is a rule, not a browser behaviour (RESOLVED)

The obvious reading is that the input's `required` attribute covers it. It does
not: `required` is enforced by the browser the person is typing into, and any
other caller — a script, a form post from elsewhere — walks past it. The
contract states the fact about the product, not about one browser.

Decided: `addTodo` refuses a description that is empty or only spaces, and the
attribute stays as well. The rule is where every caller meets it; the attribute
saves a round trip for the person who is actually typing.

## TS-D — A tick is a round trip, and a phone is not always on a good wire (ACCEPTED)

Ticking a checkbox posts a form and waits for the page to come back. On a slow
connection the mark will lag by the length of that round trip, where a
client-side list would flip it instantly.

Accepted. The alternative is the client-side store rejected in `design.md` §10,
and its costs — a second copy of the list, an optimistic state to reconcile, a
failure mode where the screen and the database disagree — are larger than a
moment's lag on a page that re-renders in a few hundred milliseconds. If the lag
ever becomes the complaint, the fix is a small piece of client code around the
checkbox alone, not a store for the whole list.

## TS-E — The tests assert today's SQL and today's markup (RESOLVED)

`tests/web` pins the exact queries the page issues, the empty list's shape, the
notice for an unmigrated database, and the two existing actions. Every one of
those is a thing this epic changes, so the tests will fail the moment a task
starts — which is the point, but only if it is expected rather than discovered.

Decided: each task updates the tests beside the behaviour it changes, in the
same pull request. A test that moved with the behaviour it covers is the record
of the change; a test deleted, skipped or loosened to get a green run is not.
The notice for an unmigrated database is kept, not dropped — a local database
without migrations must still explain itself.

## TS-F — One list, and no door on it (ACCEPTED)

There are no accounts anywhere in this product. Whoever has the site's address
sees the same list and can change it: the address is the only access control
there is, and it is not a strong one.

Accepted for this epic. Accounts would mean identity, sessions, a per-person
row, and a migration to give existing tasks an owner — an epic of its own, and
one nobody has asked for. The product is a personal list whose address is not
handed out or linked from anywhere. The trigger to revisit is the first request
for a second person to keep their own list; that is a new task in the epic's
**Changes** milestone, not work folded into these four.

## TS-G — A long task can still push the page sideways (RISK, mitigated)

TS-4's promise is that the page does not scroll sideways at phone width. A
description is free text: one long unbroken word — a URL, a pasted token —
overflows a flex row that does not wrap, and the page scrolls sideways no matter
how carefully the padding was set. The three short tasks in the brief would
never show it.

Mitigated by checking at 320px with a long unbroken description written into the
list, not only by resizing the window with short ones; the row wraps its text
and the control keeps its size. This is the single most likely way TS-4's
done-when passes on the builder's screen and fails on the person's phone.

## TS-H — What order the tasks are shown in (SETTLED)

Nothing in the plan says whether a new task goes on top or at the bottom.

Settled for now: tasks appear in the order they were added, oldest first, which
is the order the list already reads in and the order that matches "what is left
to do" for a short list. Revisit if a list long enough to scroll makes the newest
task hard to find; then newest first, or two groups — open, then done.
