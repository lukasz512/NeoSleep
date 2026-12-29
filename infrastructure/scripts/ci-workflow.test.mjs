// ci.yml shape guard (CORE-763): e2e runs as parallel shards, apart from lint/typecheck/unit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ci = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../.github/workflows/ci.yml"), "utf-8");
const job = (name) => {
  const m = new RegExp(`^  ${name}:\\n([\\s\\S]*?)(?=^  [a-z0-9-]+:\\n|(?![\\s\\S]))`, "m").exec(ci);
  assert.ok(m, `job ${name} exists`);
  return m[1];
};

test("@CORE-763 AC2 e2e is its own job, split into 4 shards that each report their own failures", () => {
  const e2e = job("e2e");
  assert.match(e2e, /shard: \[1, 2, 3, 4\]/);
  assert.match(e2e, /fail-fast: false/);
  assert.match(e2e, /--shard=\$\{\{ matrix\.shard \}\}\/4/);
});

test("@CORE-763 AC2 a shard stops after a few failures instead of running to the timeout", () => {
  assert.match(job("e2e"), /--max-failures=\d+/);
});

test("@CORE-763 AC2 the lint/typecheck/unit job no longer waits for e2e, and e2e no longer waits for it", () => {
  assert.doesNotMatch(job("test"), /test:e2e/);
  assert.doesNotMatch(job("e2e"), /^    needs:/m);
});

test("@CORE-763 AC3 a red e2e posts one failure report from the shard reports", () => {
  const report = job("e2e-report");
  assert.match(report, /needs\.e2e\.result != 'skipped'/); // failed, timed out, cancelled or setup broke
  assert.match(report, /--expect 4/);
  assert.match(report, /e2e-failures\.mjs/);
});

test("@CORE-763 AC2 one e2e-gate check fails on any shard that did not pass, and ci-health requires it", () => {
  const gate = job("e2e-gate");
  assert.match(gate, /needs: e2e/);
  assert.match(gate, /if: always\(\)/);
  assert.match(gate, /"\$E2E_RESULT" = "success"/);
  const health = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "ci-health.mjs"), "utf-8");
  assert.match(health, /WANTED_CHECKS = \[[^\]]*"e2e-gate"/);
});

test("@CORE-763 AC3 the e2e step prints e2e-failed lines into its own log so the quality gate and CI handoff name the tests", () => {
  assert.match(job("e2e"), /e2e-failures\.mjs apps\/pwa\/e2e-report\.json --log/);
});
