// CORE-547 AC1: no high or critical advisory in the dependency tree. Skipped when the registry
// cannot be reached (offline laptop); CI always has network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");

test("@CORE-547 AC1 @CORE-726 AC1 pnpm audit reports no high or critical advisory", (t) => {
  const r = spawnSync("pnpm", ["audit", "--audit-level", "high", "--json"], { cwd: root, encoding: "utf-8" });
  let report;
  try {
    report = JSON.parse(r.stdout);
  } catch {
    return t.skip("registry not reachable");
  }
  if (report.error) return t.skip(`audit unavailable: ${report.error.code ?? "error"}`);
  const { high = 0, critical = 0 } = report.metadata?.vulnerabilities ?? {};
  assert.equal(high + critical, 0, `${high} high and ${critical} critical advisories`);
});
