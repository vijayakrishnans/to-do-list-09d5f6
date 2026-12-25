"use client";

import { removeTodo, setTodoDone } from "./actions";

export type TodoItem = {
  id: number;
  description: string;
  done: boolean;
};

export function Todo({ item }: { item: TodoItem }) {
  return (
    <li className="flex items-center justify-between rounded-md border border-gray-100 p-3">
      {/* A tick is a form and a server action like every other gesture on this
          page (design.md §5). The checkbox is a real one and carries the value
          the tick sets — `done=1` when it is ticked, nothing at all when it is
          not, which `setTodoDone` reads as 0 — so ticking and unticking are the
          same post with different bodies. Submitting it as it changes is what
          needs the page's JavaScript; the post itself is the form's. */}
      <form action={setTodoDone} className="flex w-full items-center space-x-3">
        <input type="hidden" name="id" value={item.id} />
        <input
          type="checkbox"
          name="done"
          value="1"
          defaultChecked={item.done}
          onChange={(event) => event.currentTarget.form?.requestSubmit()}
          aria-label={
            item.done
              ? `Mark "${item.description}" as not done`
              : `Mark "${item.description}" as done`
          }
          className="h-4 w-4 shrink-0 accent-gray-900"
        />
        <span className={item.done ? "text-gray-400 line-through" : undefined}>
          {item.description}
        </span>
      </form>
      {/* The delete control is its own form, so a press here can never post the
          tick as well, and the only thing it posts is the task's own id — the
          button's own value, not something carried alongside it (design.md §5).
          A button inside a form submits by default; saying so is what makes it
          deliberate rather than incidental.

          It is sized to be pressed and placed away from the task's words: a
          square target of 44×44 CSS pixels (Tailwind's 11 is 2.75rem), with
          clearance from the words so that aiming at a task is not aiming at
          its delete, and `shrink-0` so a long task cannot squeeze the target
          down toward the text. The × is the only thing here a screen reader
          would otherwise read — as "×", with no idea which task it clears — so
          the control is named with the task's own words. */}
      <form action={removeTodo} className="shrink-0 pl-3">
        <button
          type="submit"
          name="id"
          value={item.id}
          aria-label={`Delete "${item.description}"`}
          className="flex h-11 w-11 items-center justify-center rounded-md text-2xl leading-none text-gray-500 hover:bg-gray-100 hover:text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-900"
        >
          &times;
        </button>
      </form>
    </li>
  );
}
