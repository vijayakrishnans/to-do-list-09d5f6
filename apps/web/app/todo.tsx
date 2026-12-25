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
      <form action={removeTodo}>
        <button name="id" className="p-1 text-3xl" value={item.id}>
          &times;
        </button>
      </form>
    </li>
  );
}
