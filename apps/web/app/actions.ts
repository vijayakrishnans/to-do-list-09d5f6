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

export const removeTodo = async (formData: FormData) => {
  await db.execute({
    sql: "DELETE FROM todos WHERE id = ?",
    args: [formData.get("id") as string],
  });

  revalidatePath("/");
};
