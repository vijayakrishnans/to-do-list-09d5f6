import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// TS-2 shapes the row, not the data: this file renders a task's row as the
// browser is handed it and checks the control that ticks it. What a tick does
// to the database is turso.test.ts's, against an in-memory D1.
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: vi.fn(async () => {
    throw new Error("rendering a row reads no database");
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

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
});
