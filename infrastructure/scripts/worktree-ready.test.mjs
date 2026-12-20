import test from "node:test";
import assert from "node:assert/strict";
import { readyPlan } from "./worktree-ready.mjs";

const labels = (p) => p.map((s) => `${s.label}:${s.skip ? "skip" : s.copyFrom ? "copy" : s.warn ? "warn" : "run"}`);

test("@CORE-674 AC1 a fresh worktree installs, migrates the test DB and copies the board token", () => {
  const plan = readyPlan({ hasModules: false, hasBoard: false, mainBoard: "/main/board.json" });
  assert.deepEqual(labels(plan), ["dependencies:run", "test database:run", "board token:copy"]);
});

test("@CORE-674 AC2 a missing board token in main is a warning, not a failure", () => {
  const plan = readyPlan({ hasModules: true, hasBoard: false, mainBoard: null });
  assert.equal(plan.find((s) => s.label === "board token").warn !== undefined, true);
});

test("@CORE-674 AC3 a ready worktree skips install and token and never overwrites", () => {
  const plan = readyPlan({ hasModules: true, hasBoard: true, mainBoard: "/main/board.json" });
  assert.deepEqual(labels(plan), ["dependencies:skip", "test database:run", "board token:skip"]);
});
