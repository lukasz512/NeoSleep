// red-on-base must also run tooling tests (node:test). Run: node --test infrastructure/scripts/red-on-base.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { groupByWorkspace, toolingTests } from "./red-on-base.mjs";

test("@CORE-647 AC3 tooling node:test files outside apps/ and packages/ are picked up for the red-on-base run", () => {
  const files = [
    ".claude/skills/ship-artifact/handover.test.mjs",
    "infrastructure/scripts/done-gate.test.mjs",
    "apps/api/src/a.spec.ts",
    "packages/ui/src/b.test.mjs",
    "infrastructure/scripts/board.mjs",
  ];
  assert.deepEqual(toolingTests(files), [".claude/skills/ship-artifact/handover.test.mjs", "infrastructure/scripts/done-gate.test.mjs"]);
  assert.deepEqual([...groupByWorkspace(files).keys()], ["apps/api", "packages/ui"]);
});
