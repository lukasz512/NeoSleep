// node --test — hunt.mjs (CORE-450).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { huntArgs } from "./hunt.mjs";

test("@CORE-450 AC1 pnpm hunt dispatches the workflow on the branch with ready=true", () => {
  assert.deepEqual(huntArgs("worktree-core-450-x"), ["workflow", "run", "e2e-flake-hunt.yml", "--ref", "worktree-core-450-x", "-f", "ready=true"]);
});

const workflow = readFileSync(fileURLToPath(new URL("../../.github/workflows/e2e-flake-hunt.yml", import.meta.url)), "utf-8");

test("@CORE-450 AC1 the workflow triggers on the label, the schedule and dispatch, never on push", () => {
  const triggers = workflow.slice(workflow.indexOf("\non:"), workflow.indexOf("\npermissions:"));
  assert.match(triggers, /pull_request:\s+types: \[labeled\]/);
  assert.doesNotMatch(triggers, /^ {2}push:/m);
});

test("@CORE-450 AC4 the ubuntu-latest leg is a measurement and the verdict step gates on always-fails", () => {
  assert.match(workflow, /continue-on-error: \$\{\{ matrix\.image == 'ubuntu-latest' \}\}/);
  assert.match(workflow, /flake-report\.mjs --gate/);
});

test("hunt refuses dev, prod and anything that is not a plain branch name", () => {
  assert.throws(() => huntArgs("dev"), /work branch/);
  assert.throws(() => huntArgs("prod"), /work branch/);
  assert.throws(() => huntArgs("x; rm -rf ."), /branch/);
});
