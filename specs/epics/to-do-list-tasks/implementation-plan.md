# to-do-list-tasks — implementation plan

The five tasks below all sit in the epic's one milestone, **Tasks**
(`mls_9S2M4G8N`). They land in the order written, one task per branch and one
pull request per task, each inside the ceiling its contract declares
(`tasks/<KEY>.TaskContract.yaml`). A task is done when its **done when** list is
true and its pull request has landed; the record of what actually shipped is
`IMPLEMENTATION-STATUS.md`.

## TS-0 — Tasks, written down

This doc set and the contract for each task, merged to `main`, with each of the
five documents attached to the epic. It changes no code.

**Done when**
- `specs/epics/to-do-list-tasks/` has `README.md`, `design.md`,
  `implementation-plan.md`, `risks-and-open-questions.md` and
  `IMPLEMENTATION-STATUS.md`
- `tasks/` has a `TaskContract.yaml` for TS-0, TS-1, TS-2, TS-3 and TS-4, each
  matching the contract attached to its task
- each of the five documents is attached to the epic with `orun spec push`

## TS-1 — Add a task

Type a task and it appears at once, waiting for you the next time you come back.

The add box moves to the top of the page with a button you can see, the form
empties itself after an add, and the action refuses a blank description so that
"nothing" really is added. The list and its `data-todos` count stay as they are.

**Done when**
- a task typed in and added shows up in the list on the page
- that task is still in the list after the page is refreshed
- adding an empty box adds nothing to the list

## TS-2 — Mark a task done

Tick a task off and the list remembers it, so you can see what is left to do.

A `done` column joins the `todos` table by migration (`020_todos_done`, applied
before the site deploys); each row grows a checkbox inside a small form that
posts the task's id and the value the tick should set; done tasks stay in the
list, marked done.

**Done when**
- ticking a task's checkbox marks it done on the page
- the task is still marked done after the page is refreshed
- unticking a task clears the done mark and it stays cleared after a refresh

## TS-3 — Delete a task

Clear tasks you no longer need, so the list only holds what is still on it.

The delete control already exists — a small × on each row. This task makes it a
real control: sized to be pressed, placed so it cannot be hit by accident, and
proved to remove exactly one task.

**Done when**
- deleting a task removes it from the list on the page
- the deleted task is still gone after the page is refreshed
- deleting one task leaves every other task in place

## TS-4 — Use it on a phone

The whole list is comfortable to read and use on a phone, not just on a big
screen.

The page stays a single page. The controls get a tap area of at least 44×44 CSS
pixels, the side padding and the page's generous vertical padding are trimmed at
phone width, and the layout is checked at 320px so nothing runs off the side.

**Done when**
- the app is a single page with no other page to navigate to
- at phone width the page does not scroll sideways
- adding, ticking off and deleting a task all work at phone width

## Sequencing note

The order is the order of what a person meets, and each rung leaves the page
usable on its own.

- **TS-0 first**, because the other four are built to it — each contract and
  each done-when below comes from it.
- **TS-1 before TS-2/TS-3**, because it settles the page's top-to-bottom shape:
  where the add box sits and how a form on this page behaves. Ticking and
  deleting then fill in the list under it.
- **TS-2 before TS-3**, because TS-2 is the one that changes the schema. Once
  the `done` column is there and migrated, TS-3 and TS-4 are page work only.
- **TS-3 before TS-4**, because TS-4 sizes the controls TS-1 and TS-3 place; it
  should be the task that looks at the finished row rather than one that
  guesses at a row still being written.
- **TS-4 last**, because it changes no behaviour: it adjusts the page and proves
  the other three still work at phone width. Landing it last means it is tested
  against the finished product.

Nothing here waits on an outside service, a credential or another repository.
The one thing the whole ladder must not break is the deploy's smoke check, which
reads `data-todos` off the live page — see `design.md` §9.
