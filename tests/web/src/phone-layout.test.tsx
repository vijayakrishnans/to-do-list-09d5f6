import { readFileSync, readdirSync } from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// TS-4 shapes the page for a hand, not the data: this file renders the page,
// the add box and a task's row as the browser is handed them and checks the
// sizes and the widths the browser lays them out from. What a gesture does to
// the database is turso.test.ts's, against an in-memory D1.
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: vi.fn(async () => {
    throw new Error("laying a page out reads no database");
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const APP_DIR = fileURLToPath(new URL("../../../apps/web/app", import.meta.url));

// Tailwind's spacing scale: one unit is 0.25rem, and the root font size is the
// browser's 16px, so `h-11` is 11 × 4 = 44 CSS pixels — the smallest tap area
// design.md §8 allows.
const SPACING_PX = 4;

const classList = (classes: string) => classes.split(/\s+/).filter(Boolean);

// The size an element declares, in CSS pixels, or null where it declares none
// (a relative size — `w-full`, `flex-1` — is not a number). Only the whole
// class counts: `min-h-11` is not `h-11`, and `w-full` is not a width.
const declaredBox = (classes: string) => {
  const size = (prefix: "h" | "w") =>
    classes.match(new RegExp(`(?:^|\\s)${prefix}-(\\d+)(?:\\s|$)`))?.[1];
  const height = size("h");
  const width = size("w");
  return {
    height: height ? Number(height) * SPACING_PX : null,
    width: width ? Number(width) * SPACING_PX : null,
  };
};

const classOf = (html: string, tag: string) =>
  html.match(new RegExp(`<${tag}[^>]*class="([^"]*)"`))?.[1] ?? "";

// A row is two forms — the tick's and the delete's — and which one a control
// lives in is the whole of "one gesture cannot post as the other".
const formsIn = (html: string) => html.match(/<form[\s\S]*?<\/form>/g) ?? [];
const tickFormIn = (html: string) => formsIn(html).find((f) => f.includes('type="checkbox"')) ?? "";
const deleteFormIn = (html: string) => formsIn(html).find((f) => f.includes("×")) ?? "";

// A fixed pixel width is the one thing that can make a page wider than the
// screen it is on; none of these may carry one.
const NO_FIXED_WIDTH = /\b[hw]-\[\d+px\]/;

type Element = { type: unknown; props: Record<string, unknown> & { children?: unknown } };

describe("the page on a phone (apps/web/app/page.tsx)", () => {
  // TS-4: "the app is a single page with no other page to navigate to." A page
  // is a file, so this is read off the tree rather than argued about: one
  // `page.tsx` and no route handler beside it.
  it("is one page: the app declares no route but /", () => {
    const routes = (readdirSync(APP_DIR, { recursive: true }) as string[])
      .filter((file) => /(^|\/)(page|route)\.(tsx?|jsx?)$/.test(file))
      .sort();

    expect(routes).toEqual(["page.tsx"]);
  });

  it("links off the site, never to a second page of it", async () => {
    const { default: Home } = await import("@/app/page");

    const links: string[] = [];
    const walk = (node: unknown) => {
      if (Array.isArray(node)) {
        node.forEach(walk);
        return;
      }
      if (!node || typeof node !== "object") return;
      const element = node as Element;
      if (element.type === "a" && typeof element.props.href === "string") {
        links.push(element.props.href);
      }
      walk(element.props.children);
    };
    walk(Home());

    // The source link, and nothing that navigates within the app.
    expect(links.length).toBeGreaterThan(0);
    for (const href of links) expect(href).toMatch(/^https?:\/\//);
  });

  // TS-4: "at phone width the page does not scroll sideways." A page scrolls
  // sideways when something on it is wider than the screen; the column below is
  // as wide as the screen it is given and never wider, so at 320px it is 320px.
  it("asks for no more width than the screen it is given", async () => {
    const { default: Home } = await import("@/app/page");
    const page = Home() as unknown as Element;
    const classes = classList(String(page.props.className));

    expect(page.type).toBe("main");
    // The whole viewport, up to a readable measure — and centred, so a wide
    // screen does not stretch the list across it.
    expect(classes).toContain("w-full");
    expect(classes).toContain("max-w-2xl");
    expect(classes).toContain("mx-auto");
    // Side padding that never reaches zero (nothing touches the edge), trimmed
    // at phone width and restored from `sm` up.
    expect(classes).toContain("px-4");
    expect(classes).toContain("sm:px-6");
    // The `py-32` that reads well on a desktop, trimmed the same way.
    expect(classes).toContain("py-8");
    expect(classes).toContain("sm:py-32");
    // And no fixed pixel width on it to overflow with.
    expect(String(page.props.className)).not.toMatch(NO_FIXED_WIDTH);
  });
});

describe("a task's row on a phone (apps/web/app/todo.tsx)", () => {
  const row = async (description = "buy milk", done = false) => {
    const { Todo } = await import("@/app/todo");
    return renderToStaticMarkup(<Todo item={{ id: 7, description, done }} />);
  };

  it("gives the tick a tap area of at least 44×44 CSS pixels", async () => {
    const html = await row();
    const target = classOf(tickFormIn(html), "label");
    const { height, width } = declaredBox(target);

    expect(height).toBeGreaterThanOrEqual(44);
    expect(width).toBeGreaterThanOrEqual(44);
    // The glyph inside it stays smaller than the target, and the target cannot
    // be squeezed toward the task's words by a long task taking the row.
    expect(declaredBox(classOf(tickFormIn(html), "input"))).not.toEqual({ height, width });
    expect(classList(target)).toContain("shrink-0");
  });

  it("gives the delete control a tap area of at least 44×44 CSS pixels", async () => {
    const html = await row();
    const { height, width } = declaredBox(classOf(deleteFormIn(html), "button"));

    expect(height).toBeGreaterThanOrEqual(44);
    expect(width).toBeGreaterThanOrEqual(44);
  });

  it("lets a long task wrap instead of widening the page", async () => {
    // A task is free text: it can be one unbroken word, and a flex item is as
    // wide as its content unless it is told it may be narrower.
    const html = await row("https://example.com/a/very/long/unbroken/thing");
    const words = classList(classOf(html, "span"));

    // The row may shrink to the space it is given, and the word itself may
    // break — these two are what keep the row inside the page at 320px.
    expect(words).toContain("min-w-0");
    expect(words).toContain("break-words");
    expect(classList(classOf(html, "li"))).toContain("flex");
    expect(html).not.toMatch(NO_FIXED_WIDTH);
  });
});

describe("the add box on a phone (apps/web/app/form.tsx)", () => {
  const addBox = async () => {
    const { Form } = await import("@/app/form");
    return renderToStaticMarkup(<Form />);
  };
  const inputIn = (html: string) => html.match(/<input[^>]*name="description"[^>]*>/)?.[0] ?? "";
  const buttonIn = (html: string) => html.match(/<button[^>]*>Add<\/button>/)?.[0] ?? "";

  it("gives the box and its button a tap area of at least 44 pixels tall", async () => {
    const html = await addBox();

    expect(declaredBox(classOf(inputIn(html), "input")).height).toBeGreaterThanOrEqual(44);
    expect(declaredBox(classOf(buttonIn(html), "button")).height).toBeGreaterThanOrEqual(44);
  });

  it("keeps the box and the button inside a 320px screen", async () => {
    const html = await addBox();
    const box = classList(classOf(inputIn(html), "input"));

    // The box takes the row's spare width, and is allowed to shrink below the
    // width an input has of its own; the button keeps its size. Without both,
    // the two together are wider than a 320px screen and the page scrolls
    // sideways.
    expect(box).toContain("min-w-0");
    expect(box).toContain("flex-1");
    expect(classList(classOf(buttonIn(html), "button"))).toContain("shrink-0");
    expect(html).not.toMatch(NO_FIXED_WIDTH);
  });
});

describe("the gestures on a phone", () => {
  // TS-4: "adding, ticking off and deleting a task all work at phone width."
  // Nothing on the page reads the viewport, so the three gestures are present,
  // and post the same forms, at every width — the page is made phone-sized by
  // CSS alone. This is the guard against the failure that would break it: a
  // control that a media query or a `matchMedia` hides on a small screen.
  it("renders one markup for every width, so no gesture can differ by screen", () => {
    const sources = readdirSync(APP_DIR)
      .filter((file) => /\.tsx?$/.test(file))
      .map((file) => readFileSync(path.join(APP_DIR, file), "utf8"));

    expect(sources.length).toBeGreaterThan(0);
    expect(sources.join("\n")).not.toMatch(/matchMedia|innerWidth|useMediaQuery|window\.screen/);
  });
});
