// CORE-684 AC6. Run: node --test infrastructure/scripts/ensure-test-schema.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureTestSchema } from "./ensure-test-schema.mjs";

const setup = () => {
  const root = mkdtempSync(join(tmpdir(), "schema-"));
  const migrationsDir = join(root, "migrations");
  mkdirSync(migrationsDir);
  writeFileSync(join(migrationsDir, "001_a.sql"), "create table a();");
  return { migrationsDir, stampFile: join(root, "stamp") };
};

test("@CORE-684 AC6 a stale test schema is migrated and synced before the push gate, then stamped", () => {
  const env = setup();
  const ran = [];
  const first = ensureTestSchema({ ...env, run: (c, a) => ran.push(a.join(" ")) });
  assert.deepEqual(first, { healed: true, ok: true });
  assert.deepEqual(ran, ["infrastructure/scripts/test-db.sh up --migrate"]);

  const second = ensureTestSchema({ ...env, run: () => assert.fail("current schema must not sync again") });
  assert.deepEqual(second, { healed: false, ok: true });

  writeFileSync(join(env.migrationsDir, "002_b.sql"), "create table b();");
  const third = ensureTestSchema({ ...env, run: (c, a) => ran.push(a.join(" ")) });
  assert.equal(third.healed, true, "a new migration makes it stale again");
});

test("@CORE-684 AC6 a failing sync blocks the push and leaves the stamp unset", () => {
  const env = setup();
  const result = ensureTestSchema({ ...env, run: () => { throw new Error("permission denied for schema test"); } });
  assert.equal(result.ok, false);
  assert.match(result.error, /permission denied/);
  assert.throws(() => readFileSync(env.stampFile));
});
