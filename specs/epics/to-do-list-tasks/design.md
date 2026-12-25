# to-do-list-tasks — design

## 1. What exists today

The list already has a shape worth keeping, and the epic is built on it rather
than beside it:

- **The page** (`apps/web/app/page.tsx`) is the whole product: one route, `/`,
  rendering the list and then the form inside a narrow centred column.
- **The list** (`apps/web/app/todo-list.tsx`) reads `SELECT * FROM todos` on
  every render and prints one row per task. It carries `data-todos="N"` — the
  row count it actually read — and the deploy's smoke check greps for it. A
  database whose migrations have not run gets a written notice, not a 500.
- **The form** (`apps/web/app/form.tsx`) takes a description and posts it to
  `addTodo`. Its button is `sr-only`, so there is a button you cannot see, and
  the form sits *below* the list.
- **The gestures** (`apps/web/app/actions.ts`) are two server actions,
  `addTodo` and `removeTodo`, each ending in `revalidatePath("/")`.
- **The database** is Cloudflare D1, one table:
  `todos(id INTEGER PRIMARY KEY AUTOINCREMENT, description TEXT NOT NULL)`. Its
  schema is a migration in `packages/db`, listed with its checksum in
  `src/manifest.ts`, applied by the `db-migrate` component before the site
  deploys.

So adding and deleting already work. What does not: a task cannot be marked
done, the add box is at the bottom with its button hidden, and the row's one
control is a small × you have to aim at.

## 2. The model: one row is one task

**Decision.** Keep the `todos` table. Add one column:

```
todos
  id            INTEGER   PRIMARY KEY AUTOINCREMENT
  description   TEXT      NOT NULL      what the task says
  done          INTEGER   NOT NULL DEFAULT 0   0 = not done, anything else = done
```

**Why.** A task is a row; nothing this epic does needs a second table, a status
column with a vocabulary, or a join. SQLite has no boolean type, so `done` is an
integer with a default — which also means every row already stored is "not
done" without a backfill.

**Why not** a separate `completions` table (one more row per tick, with a
timestamp): it invites "when did I finish this" into a design that was not asked
for it, and every read would need a join to answer the only question the page
asks. **Why not** a `status` text column (`open`/`done`/`archived`): three
states where the behaviour has two, and a string to keep spelled right forever.

## 3. The column arrives as a migration, and only as a migration

**Decision.** `020_todos_done` is a new migration in `packages/db` —
`ALTER TABLE todos ADD COLUMN done INTEGER NOT NULL DEFAULT 0` — added to
`src/manifest.ts` with its checksum (`pnpm --filter @saas/db run manifest:fix`).
The page never creates or alters anything.

**Why.** The database id is rendered at deploy time and the schema is applied by
`db-migrate`, which the site already declares it depends on in `enforced` mode:
one convergence runs cloudflare-d1 → db-migrate → web, per environment. So the
column exists before any build that writes it. An applied migration's checksum
is immutable, which is exactly why "done" gets its own migration instead of an
edit to `010_todos`.

**Why the column is additive with a default.** A Worker built before this epic
selects `*`, so it keeps working against a migrated database — it simply ignores
the column it does not know about. The dangerous direction (a new Worker writing
`done` into a database without the column) is the one the deploy order above
prevents, and it would be loud, in the deploy log, not silent.

## 4. The truth is the page, rendered fresh

**Decision.** The page keeps `export const dynamic = "force-dynamic"` and reads
the database on every request. No client-side store, no cache, no second copy.

**Why.** Three of this epic's four features are stated as facts that must hold
*after a refresh*. A page rendered from the database on every request makes that
true by construction, and the Worker's static-assets cache is read-only, so
nothing else could serve a stale list anyway. The cost is a query per page load,
which is the right price for one person's list.

## 5. Every gesture is a form and a server action

**Decision.** Four server actions, each posted by a plain form:

| Gesture | Action | Posted by |
|---|---|---|
| add | `addTodo(description)` | the add form at the top of the page |
| tick / untick | `setTodoDone(id, done)` | a small form around each row's checkbox |
| delete | `removeTodo(id)` | the form around each row's delete control |

Each ends in `revalidatePath("/")`, so the next render shows what the database
now holds. The row's checkbox is a real `<input type="checkbox">` inside a form
carrying the task's id, with the value the tick should set.

**Why.** One code path, no API surface, nothing to invalidate by hand, and the
controls work before the page has finished hydrating. The delete control already
has this shape, so the checkbox is the same idea in one more place.

## 6. An empty box adds nothing — as a rule, not a courtesy

**Decision.** `addTodo` refuses a description that is empty or only spaces; the
input keeps `required` as well.

**Why.** "Adding an empty box adds nothing to the list" is a stated fact about
the product, and `required` is a browser behaviour that a scripted post walks
straight past. The rule lives in the action, where it is true for every caller;
the attribute stays because it saves a round trip for the person who is typing.

## 7. The page reads top to bottom

**Decision.** The add box moves above the list and gets a button you can see and
press; the list follows; each row is one line — checkbox, the task's words, the
delete control. Done tasks stay in the list, marked done. The form empties
itself after a successful add.

**Why.** A to-do list is read from "what am I adding" down to "what is left".
Seeing what is left means the done ones are still on the page to compare
against; hiding them would answer a question nobody asked in this epic. A
visible button matters on a phone, where pressing Enter is not a gesture people
reach for.

**One thing to fix while we are here.** The form currently calls
`formRef.current?.reset()` in the body of the component — a no-op on the server
and a side effect during render on the client. Emptying the box after an add
belongs in the action's handler, not in the render.

## 8. One page, comfortable in a hand

**Decision.** TS-4 adds no page, no route and no navigation; it keeps the page
single. It gives the checkbox and the delete control a tap area of at least 44×44
CSS pixels, keeps the side padding so nothing touches the edge, and verifies
that the page does not scroll sideways at phone width — at 320px, the narrowest
worth naming.

**Why.** "One page" is a promise this design keeps by not breaking it, and a tap
target is a size, not a taste: the current × is sized for a mouse pointer, not a
thumb. The page's `py-32` top and bottom padding, which reads well on a desktop,
is worth trimming at phone width for the same reason.

**An honest note.** Some of TS-4's done-when facts may already hold — the app
already is a single page. That is fine: the task's job is to make all three
true and checkable, and if the honest outcome is a small diff, that is the
outcome.

## 9. What the existing checks depend on, and must keep

- **`data-todos="N"`** on the list element. Every deploy's smoke check greps the
  live page for it; it is the only thing proving the Worker reached its
  database. The list keeps it, whatever its markup becomes.
- **The "no `todos` table yet" notice.** A local database without migrations
  must say so rather than fail; there is a test for it.
- **The tests in `tests/web`.** They run the page and the actions against an
  in-memory D1 and assert the exact SQL issued, the empty list's shape, and the
  notice. Each task updates them in its own pull request — a test that changed
  with the behaviour it covers is the record, not a nuisance.

## 10. The alternative rejected

**A JSON endpoint and client-side state.** The obvious alternative was to add
`/api/todos` and let the page hold the list in the browser — fetch on mount,
push optimistically on a tick, re-fetch on change. It was rejected on three
counts. It adds a route, a serialiser, a cache and a hydration path to a
product that has none of them. It makes "still there after a refresh" a
property to be tested rather than one the design gives away. And with one list
read by one person, the whole apparatus buys nothing a plain page render does
not already do. A second alternative — keeping the done mark in the browser
(`localStorage`) — was rejected for the same reason plus a worse one: two
sources of truth for "done" drift, and the mark belongs with the task.

## 11. Out of scope

Editing a task's words, reordering the list, due dates, priorities, more than
one list, accounts, sharing, reminders, and working offline. None of them is
needed for a list one person keeps on one page. If one is wanted later it is a
task of its own, created in this epic's **Changes** milestone for the person to
schedule — not folded into these four.
