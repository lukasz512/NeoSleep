// Classification helpers of the dev UI smoke (CORE-416). Run: node --test infrastructure/scripts/smoke-dev-ui.lib.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyDiagnostic, isBlankText, loginFailure } from "./smoke-dev-ui.lib.mjs";

test("@CORE-416 AC1 a page with no real text is blank, a real page is not", () => {
  assert.equal(isBlankText(""), true);
  assert.equal(isBlankText("   \n "), true);
  assert.equal(isBlankText("Board"), true);
  assert.equal(isBlankText("Board\nBuilding\nNeeds review\nCORE-405 Tooltips on every card\nCORE-406 Context menu"), false);
});

test("@CORE-416 AC2 a Load failed warning fails the smoke, other warnings do not", () => {
  assert.equal(classifyDiagnostic({ level: "warn", message: "Load failed" }), "problem");
  assert.equal(classifyDiagnostic({ level: "warn", message: "TypeError: load failed" }), "problem");
  assert.equal(classifyDiagnostic({ level: "warn", message: "Slow response" }), "warning");
  assert.equal(classifyDiagnostic({ level: "error", message: "boom" }), "problem");
  assert.equal(classifyDiagnostic({}), "problem");
});

test("@CORE-416 AC3 a login rejection is named instead of a bare timeout", () => {
  assert.match(loginFailure(429), /rate limit/i);
  assert.match(loginFailure(401), /rejected/i);
  assert.match(loginFailure(403), /rejected/i);
  assert.equal(loginFailure(200), null);
  assert.equal(loginFailure(null), null);
});
