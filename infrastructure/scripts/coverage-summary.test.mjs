import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildTable, rowFor } from "./coverage-summary.mjs";

const summary = (lines, branches) => ({
  total: {
    lines: { pct: lines },
    branches: { pct: branches },
    functions: { pct: 50 },
    statements: { pct: 60.123 },
  },
});

test("@CORE-391 AC2 rowFor formats every metric with two decimals", () => {
  assert.equal(rowFor("api", summary(83.9, 71.2)), "| api | 83.90% | 71.20% | 50.00% | 60.12% |");
});

test("@CORE-391 AC2 rowFor shows n/a for a missing metric", () => {
  assert.match(rowFor("x", { total: {} }), /\| x \| n\/a \| n\/a \| n\/a \| n\/a \|/);
});

test("@CORE-391 AC2 buildTable lists workspaces alphabetically and skips folders without a summary", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cov-"));
  for (const [name, l] of [["pwa", 79], ["api", 84]]) {
    fs.mkdirSync(path.join(dir, name));
    fs.writeFileSync(path.join(dir, name, "coverage-summary.json"), JSON.stringify(summary(l, 70)));
  }
  fs.mkdirSync(path.join(dir, "empty"));
  const lines = buildTable(dir).split("\n");
  assert.equal(lines.length, 4);
  assert.match(lines[2], /^\| api /);
  assert.match(lines[3], /^\| pwa /);
});

test("@CORE-391 AC2 buildTable returns null when nothing was measured", () => {
  assert.equal(buildTable(path.join(os.tmpdir(), "does-not-exist-cov")), null);
});
