// CORE-350 AC6: no board consumer is wired to the dev API; the docs name prod as the board's home.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../../", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), "utf8");

const CONSUMERS = [
  ...readdirSync(join(root, ".github/workflows"))
    .filter((f) => /^(board-git-state|board-verify|ci-health|ci-failure-handoff)\.yml$/.test(f))
    .map((f) => `.github/workflows/${f}`),
  ".claude/hooks/session-start-lean.sh",
  ".claude/hooks/quality-gate.sh",
  ".claude/ci-autofix.json",
  "infrastructure/scripts/board.mjs",
  "infrastructure/scripts/board-verify.mjs",
  "infrastructure/scripts/ci-health.mjs",
  "infrastructure/scripts/board-git-state.mjs",
  "infrastructure/scripts/ci-failure-handoff.mjs",
];

test("@CORE-350 AC6 the four board workflows are all present", () => {
  assert.equal(CONSUMERS.filter((c) => c.startsWith(".github/workflows")).length, 4);
});

test("@CORE-350 AC6 no board consumer hardcodes the dev API", () => {
  for (const file of CONSUMERS) {
    assert.doesNotMatch(read(file), /neosleep-api-dev/, `${file} points at the dev API`);
  }
});

test("@CORE-350 AC6 the workflows take the board URL from the BOARD_API_URL secret", () => {
  for (const file of CONSUMERS.filter((c) => c.startsWith(".github/workflows"))) {
    assert.match(read(file), /secrets\.BOARD_API_URL/, `${file} does not read BOARD_API_URL`);
  }
});

test("@CORE-350 AC6 the docs name prod as the board's home", () => {
  assert.match(read("docs/CLAUDE_WORKFLOW.md"), /work board lives on the prod API/);
  assert.match(read("docs/INFRASTRUCTURE.md"), /work board lives on prod/);
});
