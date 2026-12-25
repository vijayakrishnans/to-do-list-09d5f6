import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// TS-1 shapes the page, not the data: this file renders the add box as the
// browser is handed it and checks where the page puts it. What an add does to
// the database is turso.test.ts's, against an in-memory D1.
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: vi.fn(async () => {
    throw new Error("rendering the add box reads no database");
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

type Element = { type: unknown; props: Record<string, unknown> & { children?: unknown } };

describe("the add box (apps/web/app/form.tsx)", () => {
  it("comes before the list on the page", async () => {
    const { default: Home } = await import("@/app/page");
    const { Form } = await import("@/app/form");
    const { TodoList } = await import("@/app/todo-list");

    const page = Home() as unknown as Element;
    const column = (page.props.children as Element[])
      .map((child) => child.props.children)
      .find(
        (children) => Array.isArray(children) && children.some((child) => child.type === Form),
      ) as Element[];

    // The add box first, the list under it.
    expect(column[0]?.type).toBe(Form);
    expect(column[1]?.type).toBe(TodoList);
  });

  it("renders a button you can see, not one hidden from sight", async () => {
    const { Form } = await import("@/app/form");

    const html = renderToStaticMarkup(<Form />);

    expect(html).toContain(">Add</button>");
    expect(html).not.toContain("sr-only");
  });

  it("keeps the box named, required, and next to its button", async () => {
    const { Form } = await import("@/app/form");

    const html = renderToStaticMarkup(<Form />);

    expect(html).toContain('name="description"');
    expect(html).toContain("required");
    expect(html.indexOf('name="description"')).toBeLessThan(html.indexOf(">Add</button>"));
  });
});
