import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// TS-2 shapes the row, not the data: this file renders a task's row as the
// browser is handed it and checks the control that ticks it. What a tick does
// to the database is turso.test.ts's, against an in-memory D1.
//
// TS-3 checks the row's other control the same way — that the delete is a real
// control that names its task and posts nothing but that task's id. What a
// delete does to the database is turso.test.ts's.
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: vi.fn(async () => {
    throw new Error("rendering a row reads no database");
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

// The row as markup, split into the forms it renders: the tick's and the
// delete's. Which form a control lives in is the whole of "one gesture cannot
// post as the other".
const formsIn = (html: string) => html.match(/<form[\s\S]*?<\/form>/g) ?? [];
const deleteFormIn = (html: string) => formsIn(html).find((form) => form.includes("×")) ?? "";

describe("a task's row (apps/web/app/todo.tsx)", () => {
  it("puts a real checkbox beside the task's words, in the form that names the task", async () => {
    const { Todo } = await import("@/app/todo");

    const html = renderToStaticMarkup(<Todo item={{ id: 7, description: "buy milk", done: false }} />);

    expect(html).toContain('type="checkbox"');
    // The id the post carries, and the value a tick sets on it.
    expect(html).toContain('name="id"');
    expect(html).toContain('value="7"');
    expect(html).toContain('name="done"');
    expect(html).toContain('value="1"');
    // One line, read left to right: the checkbox, then the words.
    expect(html.indexOf('type="checkbox"')).toBeLessThan(html.indexOf("buy milk"));
  });

  it("shows the mark on a task that is done, and no mark on one that is not", async () => {
    const { Todo } = await import("@/app/todo");

    const done = renderToStaticMarkup(<Todo item={{ id: 7, description: "buy milk", done: true }} />);
    const open = renderToStaticMarkup(<Todo item={{ id: 7, description: "buy milk", done: false }} />);

    // A ticked checkbox, and the words struck through.
    expect(done).toContain("checked");
    expect(done).toContain("line-through");
    expect(open).not.toContain("checked");
    expect(open).not.toContain("line-through");
  });

  it("says which way the tick will go", async () => {
    const { Todo } = await import("@/app/todo");

    const done = renderToStaticMarkup(<Todo item={{ id: 7, description: "buy milk", done: true }} />);
    const open = renderToStaticMarkup(<Todo item={{ id: 7, description: "buy milk", done: false }} />);

    expect(done).toContain("as not done");
    expect(open).toContain("as done");
    expect(open).not.toContain("as not done");
    expect(done).toContain("buy milk");
  });

  it("keeps the delete control in its own form, so one gesture cannot post as the other", async () => {
    const { Todo } = await import("@/app/todo");

    const html = renderToStaticMarkup(<Todo item={{ id: 7, description: "buy milk", done: false }} />);

    // Two forms: the tick's, and the delete's. Neither is nested in the other.
    expect(html.match(/<form/g)).toHaveLength(2);
    expect(html).toContain("×");
  });

  // TS-3: the delete is a real control — deliberate, named, and posting the
  // task's own id from its own form and nothing else.
  it("is a button that submits, not one that looks like one", async () => {
    const { Todo } = await import("@/app/todo");

    const html = renderToStaticMarkup(<Todo item={{ id: 7, description: "buy milk", done: false }} />);

    // The post is the form's and the button is what makes it, so the button has
    // to be the kind that submits one.
    expect(deleteFormIn(html)).toContain('type="submit"');
  });

  it("posts the task's own id, and carries no other value that could post as a tick", async () => {
    const { Todo } = await import("@/app/todo");

    const html = renderToStaticMarkup(<Todo item={{ id: 7, description: "buy milk", done: false }} />);
    const deleteForm = deleteFormIn(html);

    // The id the delete names, from the button's own value.
    expect(deleteForm).toContain('name="id"');
    expect(deleteForm).toContain('value="7"');
    // Nothing in this form names `done`, so no press here can move a tick; and
    // the tick's box is in the other form.
    expect(deleteForm).not.toContain('name="done"');
    expect(deleteForm).not.toContain('type="checkbox"');
  });

  it("says which task it clears, and sits past the task's words", async () => {
    const { Todo } = await import("@/app/todo");

    const html = renderToStaticMarkup(<Todo item={{ id: 7, description: "buy milk", done: false }} />);

    // A screen reader reads "Delete "buy milk"" rather than a bare ×.
    expect(deleteFormIn(html)).toContain('aria-label="Delete &quot;buy milk&quot;"');
    // Read left to right, and so aimed at: the words first, the delete past
    // them, rather than the delete sitting on top of the task it clears.
    expect(html.indexOf("buy milk")).toBeLessThan(html.indexOf("×"));
  });

  it("gives the delete control a target sized to be pressed", async () => {
    const { Todo } = await import("@/app/todo");

    const html = renderToStaticMarkup(<Todo item={{ id: 7, description: "buy milk", done: false }} />);
    const deleteForm = deleteFormIn(html);

    // A square target of 44×44 CSS pixels: Tailwind's 11 is 2.75rem. The glyph
    // inside it stays smaller than the target, and the control cannot be
    // squeezed by a long task taking the row's width.
    expect(deleteForm).toContain("h-11");
    expect(deleteForm).toContain("w-11");
    expect(deleteForm).toContain("shrink-0");
  });
});
