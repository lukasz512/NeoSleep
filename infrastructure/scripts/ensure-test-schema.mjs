#!/usr/bin/env node
// ensure-test-schema (CORE-684) — heals a stale local test schema before the pre-push test gate.
// A migration that landed after the last sync leaves `test` without a table (test.territory) and
// the API tests fail for a reason no diff explains. The stamp is a hash of apps/api/migrations;
// when it differs from the last synced one, this runs migrate + sync-test-schema, then records it.
// The stamp lives in the git common dir, one per worktree, because every worktree has its own database.
//
//   node infrastructure/scripts/ensure-test-schema.mjs     → exit 0 healed or already current, 1 sync failed
//
// English only (CLAUDE.md). No dependencies beyond Node.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Hash of every migration file's name and content, so an edited or added migration changes it. */
export function migrationsHash(dir) {
  const hash = createHash("sha1");
  for (const name of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    hash.update(name).update(readFileSync(join(dir, name)));
  }
  return hash.digest("hex");
}

export function readStamp(file) {
  try {
    return readFileSync(file, "utf-8").trim();
  } catch {
    // benign: never synced on this machine
    return null;
  }
}

/**
 * @returns {{ healed: boolean, ok: boolean, error?: string }}
 * `run(command, args)` throws on a non-zero exit; it is injectable for tests.
 */
export function ensureTestSchema({ migrationsDir, stampFile, run }) {
  const current = migrationsHash(migrationsDir);
  if (readStamp(stampFile) === current) return { healed: false, ok: true };
  try {
    // test-db.sh up --migrate points DATABASE_URL at this worktree's local database and runs migrate +
    // sync-test-schema there. A bare `pnpm migrate` would read the root .env, which is Supabase.
    run("bash", ["infrastructure/scripts/test-db.sh", "up", "--migrate"]);
  } catch (err) {
    return { healed: false, ok: false, error: err instanceof Error ? err.message : String(err) };
  }
  writeFileSync(stampFile, `${current}\n`);
  return { healed: true, ok: true };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const git = (...args) => execFileSync("git", args, { encoding: "utf-8" }).trim();
  const root = git("rev-parse", "--show-toplevel");
  const common = resolve(root, git("rev-parse", "--git-common-dir"));
  const migrationsDir = join(root, "apps/api/migrations");
  if (!existsSync(migrationsDir)) process.exit(0);
  const result = ensureTestSchema({
    migrationsDir,
    stampFile: join(common, `neo-test-schema-${basename(root)}.stamp`),
    run: (command, args) => execFileSync(command, args, { cwd: root, stdio: "inherit" }),
  });
  if (result.healed) process.stdout.write("pre-push: the local test schema was stale; migrated and synced it.\n");
  if (!result.ok) {
    process.stderr.write(`pre-push: the local test schema is stale and sync-test-schema failed (${result.error}). Fix the database, then push again.\n`);
    process.exit(1);
  }
}
