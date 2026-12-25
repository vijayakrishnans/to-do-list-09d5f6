import { beforeEach, describe, expect, it, vi } from "vitest";

// A tiny in-memory stand-in for a D1 database: enough SQL to run the page's
// four statements (select, insert, update, delete). `done` is an INTEGER, as
// SQLite stores it — there is no boolean there (design.md §2). `tableExists`
// is whether the migrations ran: without them, D1 answers as it does for a
// missing table.
type Row = { id: number; description: string; done: number };
let todos: Row[] = [];
let tableExists = false;
let nextId = 1;
const calls: { sql: string; args: unknown[] }[] = [];

const d1 = {
  prepare(sql: string) {
    let args: unknown[] = [];
    const stmt = {
      bind(...a: unknown[]) {
        args = a;
        return stmt;
      },
      async all() {
        calls.push({ sql, args });
        if (!tableExists && /\btodos\b/.test(sql)) {
          throw new Error("D1_ERROR: no such table: todos: SQLITE_ERROR");
        }
        if (sql === "SELECT * FROM todos") return { results: todos.map((t) => ({ ...t })), meta: { changes: 0 } };
        if (sql.startsWith("INSERT INTO todos")) {
          todos.push({ id: nextId++, description: String(args[0]), done: 0 });
          return { results: [], meta: { changes: 1 } };
        }
        if (sql.startsWith("UPDATE todos SET done")) {
          const row = todos.find((t) => String(t.id) === String(args[1]));
          if (row) row.done = Number(args[0]);
          return { results: [], meta: { changes: row ? 1 : 0 } };
        }
        if (sql.startsWith("DELETE FROM todos")) {
          const before = todos.length;
          todos = todos.filter((t) => String(t.id) !== String(args[0]));
          return { results: [], meta: { changes: before - todos.length } };
        }
        throw new Error(`unexpected sql: ${sql}`);
      },
    };
    return stmt;
  },
};
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: vi.fn(async () => ({ env: { DB: d1 } })),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(() => {
  todos = [];
  tableExists = false;
  nextId = 1;
  calls.length = 0;
  // Each test counts its own calls to the mocked revalidatePath.
  vi.clearAllMocks();
});

describe("lib/turso (the libSQL execute shape over D1)", () => {
  it("runs a plain statement and a parameterised one", async () => {
    const { db } = await import("@/lib/turso");
    tableExists = true;
    await db.execute({ sql: "INSERT INTO todos (description) VALUES (?)", args: ["write tests"] });
    const result = await db.execute("SELECT * FROM todos");
    expect(result.rows).toEqual([{ id: 1, description: "write tests", done: 0 }]);
    expect(calls[0]).toEqual({ sql: "INSERT INTO todos (description) VALUES (?)", args: ["write tests"] });
  });
});

describe("the todo list and its actions", () => {
  type Element = { type: string; props: Record<string, unknown> & { children?: unknown } };

  // The done mark each row of a rendered list carries, in row order.
  const doneMarks = (list: Element) =>
    (list.props.children as Element[]).map(
      (row) => (row.props.item as { done: boolean }).done,
    );

  it("reads the migrated table, and renders an empty, hidden list on a fresh database", async () => {
    const { TodoList } = await import("@/app/todo-list");
    tableExists = true;
    const list = (await TodoList()) as unknown as Element;
    expect(list.type).toBe("ul");
    expect(list.props["data-todos"]).toBe(0);
    expect(list.props.hidden).toBe(true);
    expect(list.props.children).toEqual([]);
    // One read, and nothing created: the schema is the migrations' job.
    expect(calls.map((c) => c.sql)).toEqual(["SELECT * FROM todos"]);
  });

  it("lists every row, and says how many it read", async () => {
    const { TodoList } = await import("@/app/todo-list");
    tableExists = true;
    todos = [
      { id: 1, description: "write tests", done: 0 },
      { id: 2, description: "ship it", done: 0 },
    ];
    const list = (await TodoList()) as unknown as Element;
    expect(list.props["data-todos"]).toBe(2);
    expect(list.props.hidden).toBe(false);
    const items = list.props.children as Element[];
    expect(items.map((i) => (i.props.item as { description: string }).description)).toEqual([
      "write tests",
      "ship it",
    ]);
  });

  it("names the missing migrations instead of failing the page", async () => {
    const { TodoList } = await import("@/app/todo-list");
    const notice = (await TodoList()) as unknown as Element;
    expect(notice.type).toBe("p");
    expect(notice.props.role).toBe("alert");
    expect(JSON.stringify(notice.props.children)).toContain("db:migrate:local");
    expect(tableExists).toBe(false);
  });

  it("does not swallow any other database error", async () => {
    const { TodoList } = await import("@/app/todo-list");
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    vi.mocked(getCloudflareContext).mockRejectedValueOnce(new Error("D1_ERROR: network down"));
    await expect(TodoList()).rejects.toThrow("network down");
  });

  it("adds and removes todos through the server actions", async () => {
    const { addTodo, removeTodo } = await import("@/app/actions");
    const { revalidatePath } = await import("next/cache");
    tableExists = true;
    const add = new FormData();
    add.set("description", "buy milk");
    await expect(addTodo(add)).resolves.toEqual({ added: true });
    expect(todos).toEqual([{ id: 1, description: "buy milk", done: 0 }]);
    const remove = new FormData();
    remove.set("id", "1");
    await removeTodo(remove);
    expect(todos).toEqual([]);
    expect(revalidatePath).toHaveBeenCalledWith("/");
  });

  // TS-1: a typed task shows up in the list, and is still there the next time
  // the page renders — the list is the database, not something the browser
  // holds.
  it("shows a newly added task in the list, on this render and the next", async () => {
    const { addTodo } = await import("@/app/actions");
    const { TodoList } = await import("@/app/todo-list");
    tableExists = true;

    const add = new FormData();
    add.set("description", "buy milk");
    await addTodo(add);

    const descriptions = (list: Element) =>
      (list.props.children as Element[]).map(
        (i) => (i.props.item as { description: string }).description,
      );

    const rendered = (await TodoList()) as unknown as Element;
    expect(rendered.props["data-todos"]).toBe(1);
    expect(rendered.props.hidden).toBe(false);
    expect(descriptions(rendered)).toEqual(["buy milk"]);

    // A refresh is another render of the page, which reads the table again.
    const refreshed = (await TodoList()) as unknown as Element;
    expect(descriptions(refreshed)).toEqual(["buy milk"]);
    expect(calls.filter((c) => c.sql === "SELECT * FROM todos")).toHaveLength(2);
  });

  it("adds nothing for an empty box: no row, and nothing to revalidate", async () => {
    const { addTodo } = await import("@/app/actions");
    const { revalidatePath } = await import("next/cache");
    const { TodoList } = await import("@/app/todo-list");
    tableExists = true;

    for (const description of ["", "   ", "\t\n "]) {
      const add = new FormData();
      add.set("description", description);
      await expect(addTodo(add)).resolves.toEqual({ added: false });
    }
    // A post with no description field at all is the same nothing.
    await expect(addTodo(new FormData())).resolves.toEqual({ added: false });

    expect(todos).toEqual([]);
    expect(calls.filter((c) => c.sql.startsWith("INSERT"))).toEqual([]);
    expect(revalidatePath).not.toHaveBeenCalled();

    const rendered = (await TodoList()) as unknown as Element;
    expect(rendered.props["data-todos"]).toBe(0);
  });

  it("stores the description without the spaces around it", async () => {
    const { addTodo } = await import("@/app/actions");
    tableExists = true;

    const add = new FormData();
    add.set("description", "  buy milk  ");
    await expect(addTodo(add)).resolves.toEqual({ added: true });

    expect(calls.find((c) => c.sql.startsWith("INSERT"))?.args).toEqual(["buy milk"]);
    expect(todos).toEqual([{ id: 1, description: "buy milk", done: 0 }]);
  });

  // TS-2: the tick is written to the row, and it is still there the next time
  // the page renders. The mark is the database's, not the browser's.
  it("marks a task done, and the mark is still there after a refresh", async () => {
    const { setTodoDone } = await import("@/app/actions");
    const { TodoList } = await import("@/app/todo-list");
    const { revalidatePath } = await import("next/cache");
    tableExists = true;
    todos = [{ id: 1, description: "buy milk", done: 0 }];

    // A ticked checkbox posts `done`, and that is the value the tick sets.
    const tick = new FormData();
    tick.set("id", "1");
    tick.set("done", "1");
    await setTodoDone(tick);

    expect(todos).toEqual([{ id: 1, description: "buy milk", done: 1 }]);
    expect(calls.at(-1)).toEqual({
      sql: "UPDATE todos SET done = ? WHERE id = ?",
      args: [1, "1"],
    });
    expect(revalidatePath).toHaveBeenCalledWith("/");

    const rendered = (await TodoList()) as unknown as Element;
    expect(doneMarks(rendered)).toEqual([true]);

    // A refresh is another render of the page, which reads the table again.
    const refreshed = (await TodoList()) as unknown as Element;
    expect(doneMarks(refreshed)).toEqual([true]);
  });

  // TS-2: an unticked checkbox posts no `done` at all — the value the browser
  // gives an unticked box — and that is what clears the mark.
  it("clears the mark when a task is unticked, and it stays cleared", async () => {
    const { setTodoDone } = await import("@/app/actions");
    const { TodoList } = await import("@/app/todo-list");
    tableExists = true;
    todos = [{ id: 1, description: "buy milk", done: 1 }];

    const untick = new FormData();
    untick.set("id", "1");
    await setTodoDone(untick);

    expect(todos).toEqual([{ id: 1, description: "buy milk", done: 0 }]);
    expect(calls.at(-1)?.args).toEqual([0, "1"]);

    const refreshed = (await TodoList()) as unknown as Element;
    expect(doneMarks(refreshed)).toEqual([false]);
  });

  it("marks the task that was ticked, and leaves the others alone", async () => {
    const { setTodoDone } = await import("@/app/actions");
    tableExists = true;
    todos = [
      { id: 1, description: "buy milk", done: 1 },
      { id: 2, description: "ship it", done: 0 },
    ];

    const tick = new FormData();
    tick.set("id", "2");
    tick.set("done", "1");
    await setTodoDone(tick);

    expect(todos).toEqual([
      { id: 1, description: "buy milk", done: 1 },
      { id: 2, description: "ship it", done: 1 },
    ]);
  });

  it("changes nothing for a post that names no task", async () => {
    const { setTodoDone } = await import("@/app/actions");
    const { revalidatePath } = await import("next/cache");
    tableExists = true;
    todos = [{ id: 1, description: "buy milk", done: 0 }];

    // An id that is not in the table, and a post with no id at all.
    const missing = new FormData();
    missing.set("id", "404");
    missing.set("done", "1");
    await setTodoDone(missing);
    await setTodoDone(new FormData());

    expect(todos).toEqual([{ id: 1, description: "buy milk", done: 0 }]);
    // The update matched nothing, which is not an error — and the page is
    // re-rendered either way, so nothing is left showing a mark that is not
    // in the database.
    expect(revalidatePath).toHaveBeenCalledWith("/");
  });

  // TS-3: a delete removes exactly the task it names. The statement is keyed by
  // the id the row's own form posted, so no other row can be caught by it.
  it("deletes the task that was deleted, and leaves every other task in place", async () => {
    const { removeTodo } = await import("@/app/actions");
    const { TodoList } = await import("@/app/todo-list");
    const { revalidatePath } = await import("next/cache");
    tableExists = true;
    todos = [
      { id: 1, description: "buy milk", done: 0 },
      { id: 2, description: "ship it", done: 1 },
      { id: 3, description: "call mum", done: 0 },
    ];

    const remove = new FormData();
    remove.set("id", "2");
    await removeTodo(remove);

    // One row gone, with its words and its mark; both neighbours as they were,
    // in the order they were.
    expect(todos).toEqual([
      { id: 1, description: "buy milk", done: 0 },
      { id: 3, description: "call mum", done: 0 },
    ]);
    expect(calls.at(-1)).toEqual({ sql: "DELETE FROM todos WHERE id = ?", args: ["2"] });
    expect(revalidatePath).toHaveBeenCalledWith("/");

    const descriptions = (list: Element) =>
      (list.props.children as Element[]).map(
        (i) => (i.props.item as { description: string }).description,
      );

    // Gone on the render that follows the delete.
    const rendered = (await TodoList()) as unknown as Element;
    expect(rendered.props["data-todos"]).toBe(2);
    expect(descriptions(rendered)).toEqual(["buy milk", "call mum"]);

    // And still gone after a refresh — another render, reading the table again.
    const refreshed = (await TodoList()) as unknown as Element;
    expect(descriptions(refreshed)).toEqual(["buy milk", "call mum"]);
    expect(calls.filter((c) => c.sql === "SELECT * FROM todos")).toHaveLength(2);
  });

  it("removes one task per post, and reads back exactly that many", async () => {
    const { removeTodo } = await import("@/app/actions");
    const { TodoList } = await import("@/app/todo-list");
    tableExists = true;
    todos = [
      { id: 1, description: "buy milk", done: 0 },
      { id: 2, description: "ship it", done: 0 },
      { id: 3, description: "call mum", done: 0 },
    ];

    const remove = new FormData();
    remove.set("id", "1");
    await removeTodo(remove);

    // One post, one row: not the table, and not nothing.
    expect(todos).toHaveLength(2);
    const rendered = (await TodoList()) as unknown as Element;
    expect(rendered.props["data-todos"]).toBe(2);
    const descriptions = (rendered.props.children as Element[]).map(
      (i) => (i.props.item as { description: string }).description,
    );
    expect(descriptions).toEqual(["ship it", "call mum"]);
  });

  it("clears the last task too, leaving an empty list and no error", async () => {
    const { removeTodo } = await import("@/app/actions");
    const { TodoList } = await import("@/app/todo-list");
    tableExists = true;
    todos = [{ id: 1, description: "buy milk", done: 0 }];

    const remove = new FormData();
    remove.set("id", "1");
    await removeTodo(remove);

    expect(todos).toEqual([]);
    const rendered = (await TodoList()) as unknown as Element;
    expect(rendered.props["data-todos"]).toBe(0);
    expect(rendered.props.hidden).toBe(true);
  });

  it("changes nothing for a delete that names no task", async () => {
    const { removeTodo } = await import("@/app/actions");
    const { revalidatePath } = await import("next/cache");
    tableExists = true;
    todos = [
      { id: 1, description: "buy milk", done: 0 },
      { id: 2, description: "ship it", done: 0 },
    ];

    // An id that is not in the table, and a post with no id at all.
    const missing = new FormData();
    missing.set("id", "404");
    await removeTodo(missing);
    await removeTodo(new FormData());

    expect(todos).toEqual([
      { id: 1, description: "buy milk", done: 0 },
      { id: 2, description: "ship it", done: 0 },
    ]);
    // The delete matched nothing, which is not an error — and the page is
    // re-rendered either way, so a press on a row that is already gone is
    // never left half-applied.
    expect(revalidatePath).toHaveBeenCalledWith("/");
  });
});
