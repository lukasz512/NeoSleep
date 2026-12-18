import test from "node:test";
import assert from "node:assert/strict";
import { planGate } from "./gate.mjs";

test("@CORE-668 AC1 a pwa-only diff runs lint, typecheck and test for apps/pwa only", () => {
  const steps = planGate(["apps/pwa/src/a.ts"], ["apps/pwa"]);
  assert.deepEqual(steps.map((s) => s.label), ["apps/pwa lint", "apps/pwa typecheck", "apps/pwa test"]);
});

test("@CORE-668 AC2 a .claude-only diff runs tooling tests only", () => {
  const steps = planGate([".claude/hooks/x.sh"], []);
  assert.deepEqual(steps.map((s) => s.label), ["tooling tests"]);
});

test("@CORE-668 AC3 a docs-only diff runs nothing", () => {
  assert.deepEqual(planGate(["docs/a.md"], []), []);
});
