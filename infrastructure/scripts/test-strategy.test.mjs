import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

// Every workspace that has a vitest config must use the shared preset (hoisting, D5).
const WORKSPACES = [
  "apps/api",
  "apps/pwa",
  "apps/web",
  "packages/documents",
  "packages/prefs",
  "packages/stores",
  "packages/ui",
];

test("@CORE-391 AC1 root has one coverage command and one catalog version of the provider", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.match(pkg.scripts.coverage, /--coverage/);
  assert.equal(pkg.devDependencies["@vitest/coverage-v8"], "catalog:");
  assert.match(read("pnpm-workspace.yaml"), /"@vitest\/coverage-v8":/);
});

test("@CORE-391 AC1 every test workspace uses the shared coverage preset", () => {
  for (const ws of WORKSPACES) {
    assert.match(read(`${ws}/vitest.config.ts`), /coverage:\s*sharedCoverage\(/, `${ws} is missing sharedCoverage()`);
  }
  assert.match(read("vite.shared.ts"), /export function sharedCoverage/);
});

test("@CORE-391 AC2 CI runs coverage, prints the table and uploads the reports without thresholds", () => {
  const ci = read(".github/workflows/ci.yml");
  assert.match(ci, /pnpm --filter @neo\/api test -- --coverage/);
  assert.match(ci, /coverage-summary\.mjs --summary "\$GITHUB_STEP_SUMMARY"/);
  assert.match(ci, /upload-artifact@v4/);
  assert.doesNotMatch(read("vite.shared.ts"), /thresholds/);
});

test("@CORE-391 AC3 risk classes define A, B and C with floors, and the baseline exists", () => {
  const classes = read("docs/testing/risk-classes.md");
  for (const c of ["Class A", "Class B", "Class C"]) assert.match(classes, new RegExp(c));
  assert.match(classes, /90%/);
  assert.match(classes, /75%/);
  assert.ok(fs.existsSync(path.join(root, "docs/testing/coverage-baseline-2026-12-07.md")));
});

test("@CORE-391 AC4 strategy doc and ADR-030 exist and point at each other's facts", () => {
  assert.match(read("docs/ADR-030-risk-based-test-strategy.md"), /risk-classes\.md/);
  const strategy = read("docs/testing/strategy.md");
  assert.match(strategy, /ADR-030/);
  assert.match(strategy, /Certification map/);
});
