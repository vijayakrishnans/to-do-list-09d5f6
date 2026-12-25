"use client";

import { useRef } from "react";
import { useFormStatus } from "react-dom";

import { addTodo } from "./actions";

function Submit() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      aria-disabled={pending}
      className="shrink-0 rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white aria-disabled:opacity-50"
    >
      Add
    </button>
  );
}

export function Form() {
  const formRef = useRef<HTMLFormElement>(null);

  // Emptying the box after an add belongs in the handler: in the body of the
  // component it was a no-op on the server and a side effect during render on
  // the client. It happens only when a row was really written, so a refused
  // post leaves what was typed where it was.
  const submit = async (formData: FormData) => {
    const { added } = await addTodo(formData);
    if (added) formRef.current?.reset();
  };

  return (
    <form
      ref={formRef}
      action={submit}
      className="flex items-center gap-2 rounded-md border border-gray-300 p-2 pl-3 shadow-sm"
    >
      <input
        id="description"
        name="description"
        placeholder="Insert new todo"
        className="w-full text-black outline-none"
        required
        aria-label="Description of todo"
        type="text"
        autoFocus
      />

      <Submit />
    </form>
  );
}
