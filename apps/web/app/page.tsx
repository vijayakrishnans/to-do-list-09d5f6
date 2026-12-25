import { TodoList } from "./todo-list";
import { Form } from "./form";
import { SITE_NAME, SOURCE_URL } from "@/lib/site";

// The list reads D1 on every request. On Vercel the page was pre-rendered
// and refreshed by revalidatePath('/') through ISR; the Worker's static-assets
// cache is read-only, so the page renders dynamically instead.
export const dynamic = "force-dynamic";

export default function Home() {
  return (
    // The one page, laid out for a hand first (design.md §8). `w-full` with
    // `max-w-2xl` means the column takes the screen it is given and asks for no
    // more, so at 320px it is 320px wide and nothing hangs off the side; the
    // side padding never drops to zero (nothing touches the edge) but is
    // trimmed at phone width, along with the `py-32` that reads well on a
    // desktop and wastes half a phone screen. Every width here is relative —
    // there is no fixed pixel width on the page to overflow with.
    <main className="mx-auto w-full max-w-2xl space-y-8 px-4 py-8 sm:space-y-12 sm:px-6 sm:py-32">
      <div className="space-y-3 text-center">
        <h1 className="text-3xl font-medium">{SITE_NAME}</h1>
        <p className="text-gray-500">
          SQLite on Cloudflare D1 ·{" "}
          <a href={SOURCE_URL} className="underline">
            source
          </a>
        </p>
      </div>

      {/* The page reads top to bottom: add a task here, then the list. */}
      <div className="space-y-3">
        <Form />
        <TodoList />
      </div>
    </main>
  );
}
