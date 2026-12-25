"use server";

import { revalidatePath } from "next/cache";

import { db } from "@/lib/turso";

// "Adding an empty box adds nothing to the list" is a rule about the product,
// not a behaviour of one browser: `required` on the input is enforced by
// whoever is typing, and a scripted post walks straight past it. Trimming
// first is what makes a box holding only spaces empty here as well, and the
// description that gets stored is the trimmed one.
//
// The result says whether a row was written, which is how the form knows
// whether to empty its box.
export const addTodo = async (formData: FormData) => {
  const description = String(formData.get("description") ?? "").trim();

  if (description === "") return { added: false };

  await db.execute({
    sql: "INSERT INTO todos (description) VALUES (?)",
    args: [description],
  });

  revalidatePath("/");

  return { added: true };
};

// The tick and the untick are one gesture with two values. The row's checkbox
// is a real checkbox inside a form carrying the task's id, so a tick posts
// `done=1` and an untick posts no `done` at all — which is the value the
// browser gives an unticked box, and the value this reads as 0. Nothing has to
// compute the opposite of the current state, so a stale page cannot post a
// tick where an untick was meant (design.md §5).
//
// The column's own rule is "0 = not done, anything else = done" (design.md
// §2), so anything posted under `done` counts as a tick.
export const setTodoDone = async (formData: FormData) => {
  await db.execute({
    sql: "UPDATE todos SET done = ? WHERE id = ?",
    args: [formData.get("done") === null ? 0 : 1, formData.get("id") as string],
  });

  revalidatePath("/");
};

// The delete posts the task's own id, from the button's value in the row's own
// form, so the statement names exactly one row and can only remove that one.
// A post that names a task which is not there (or names none at all) matches
// nothing, which is not an error — and the page is re-rendered either way, so
// nothing is left showing a row the database no longer holds.
export const removeTodo = async (formData: FormData) => {
  await db.execute({
    sql: "DELETE FROM todos WHERE id = ?",
    args: [formData.get("id") as string],
  });

  revalidatePath("/");
};
