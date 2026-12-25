#!/usr/bin/env node
// Applies packages/db's migrations, in manifest order, to wrangler's LOCAL D1
// — the database `next dev` (through wrangler's platform proxy) and
// `wrangler dev` bind as DB. Deployed environments never run this: the
// db-migrate component applies the same files to stage and prod over the D1
// REST API, before the Worker deploys.
//
//   pnpm --filter @app/web db:migrate:local      # runs this from apps/web
//
// It keeps the same ledger the runner does. `_migrations_applied` — the table
// the control migration creates — records what has been applied and with which
// checksum, and a migration already in it is skipped. Most migrations are
// written idempotently (`IF NOT EXISTS`) and would survive a second run
// anyway; `020_todos_done` is an `ALTER TABLE ... ADD COLUMN`, and SQLite has
// no `ADD COLUMN IF NOT EXISTS`, so re-applying it is an error rather than a
// no-op. The ledger is what makes this re-runnable, exactly as it is for the
// deployed runner, and it is what stops one such migration from blocking every
// migration written after it.
//
// Needs the rendered wrangler.jsonc (committed; `pnpm run wire:fixture`
// re-renders it) and wrangler on PATH (a package script has it).
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const db = resolve(dirname(fileURLToPath(import.meta.url)), "../../packages/db/src");
const migrationsDir = resolve(db, "migrations");
const config = process.argv[2] ?? "wrangler.jsonc";

// The entries of packages/db/src/manifest.ts, read the way its own
// `manifest:fix` reads them: one object per migration, in the order the file
// lists them.
const entryRe =
  /id:\s*"([^"]+)",\s*context:\s*"([^"]+)",\s*path:\s*"([^"]+)",\s*checksum:\s*"([0-9a-f]{64})"/g;
const entries = [...readFileSync(resolve(db, "manifest.ts"), "utf8").matchAll(entryRe)].map(
  ([, id, context, path, checksum]) => ({ id, context, path, checksum }),
);
if (entries.length === 0) {
  console.error("migrations: packages/db/src/manifest.ts lists no migrations");
  process.exit(1);
}

function wrangler(args, { capture = false } = {}) {
  return spawnSync("wrangler", ["d1", "execute", "DB", "--local", "--config", config, ...args], {
    stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
    encoding: "utf8",
  });
}

// What this local database has already been given. The ledger table is created
// by the first migration, so before it exists there is nothing applied: an
// empty ledger, not a failure. Any other error is one.
function readLedger() {
  const r = wrangler(["--json", "--command", "SELECT id, checksum FROM _migrations_applied"], {
    capture: true,
  });
  const output = `${r.stdout ?? ""}${r.stderr ?? ""}`;
  if (r.status === 0) {
    try {
      const rows = JSON.parse(r.stdout)?.[0]?.results ?? [];
      return new Map(rows.map((row) => [String(row.id), String(row.checksum)]));
    } catch {
      // A body that is not the JSON we asked for is an error, below.
    }
  }
  if (/no such table/i.test(output)) return new Map();
  console.error("migrations: could not read the local ledger (_migrations_applied)");
  if (output.trim()) console.error(output.trim());
  process.exit(r.status || 1);
}

const ledger = readLedger();
let applied = 0;

for (const entry of entries) {
  const file = resolve(migrationsDir, entry.path);
  const checksum = createHash("sha256").update(readFileSync(file)).digest("hex");
  if (checksum !== entry.checksum) {
    console.error(
      `migrations: ${entry.id} — the manifest records ${entry.checksum}, the file hashes to ${checksum}`,
    );
    process.exit(1);
  }

  const recorded = ledger.get(entry.id);
  if (recorded !== undefined) {
    // An applied migration's checksum is immutable: a file that has changed
    // since is a different migration wearing the same name.
    if (recorded !== checksum) {
      console.error(
        `migrations: ${entry.id} — applied with ${recorded}, the file now hashes to ${checksum}`,
      );
      process.exit(1);
    }
    console.log(`migrations: ${entry.id} — already applied`);
    continue;
  }

  console.log(`migrations: ${entry.path} → local D1 (DB)`);
  const r = wrangler(["--file", file]);
  if (r.status !== 0) {
    console.error(`migrations: ${entry.path} failed${r.error ? ` (${r.error.message})` : ""}`);
    process.exit(r.status ?? 1);
  }

  const w = wrangler(
    [
      "--command",
      `INSERT INTO _migrations_applied (id, context, checksum) VALUES ('${entry.id}', '${entry.context}', '${checksum}')`,
    ],
    { capture: true },
  );
  if (w.status !== 0) {
    console.error(
      `migrations: ${entry.path} applied, but the ledger was not written — the next run would re-apply it`,
    );
    const output = `${w.stdout ?? ""}${w.stderr ?? ""}`.trim();
    if (output) console.error(output);
    process.exit(w.status ?? 1);
  }
  applied += 1;
}

console.log(`migrations: ${applied} applied, ${entries.length - applied} already in the local ledger`);
