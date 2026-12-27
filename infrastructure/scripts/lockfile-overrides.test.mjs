import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const lock = readFileSync(new URL("../../pnpm-lock.yaml", import.meta.url), "utf-8").split("\n");

test("@CORE-742 AC1 the lockfile overrides block has no duplicate key", () => {
  const start = lock.indexOf("overrides:");
  assert.ok(start >= 0, "overrides block exists");
  const keys = [];
  for (let i = start + 1; i < lock.length && /^ {2}\S/.test(lock[i]); i++) keys.push(lock[i].replace(/^ {2}/, "").replace(/:\s.*$/, ""));
  assert.ok(keys.length > 0);
  const dupes = keys.filter((k, i) => keys.indexOf(k) !== i);
  assert.deepEqual(dupes, []);
});

test("@CORE-742 AC1 package.json overrides match the lockfile overrides", () => {
  const pkg = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf-8"));
  const start = lock.indexOf("overrides:");
  let n = 0;
  for (let i = start + 1; i < lock.length && /^ {2}\S/.test(lock[i]); i++) n++;
  assert.equal(n, Object.keys(pkg.pnpm.overrides).length);
});
