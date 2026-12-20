import { test } from "node:test";
import assert from "node:assert/strict";
import { groupByWorkspace, nodeTestFiles } from "./red-on-base.mjs";

test("@CORE-547 AC1 red-on-base picks up node --test files outside the workspaces", () => {
  const files = ["infrastructure/scripts/audit-high.test.mjs", "apps/api/src/a.spec.ts", "packages/ui/b.test.mjs", "README.md"];
  assert.deepEqual(nodeTestFiles(files), ["infrastructure/scripts/audit-high.test.mjs"]);
  assert.deepEqual([...groupByWorkspace(files).keys()], ["apps/api", "packages/ui"]);
});
