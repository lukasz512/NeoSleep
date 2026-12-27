import test from "node:test";
import assert from "node:assert/strict";
import { ticketOf, nextStep, format } from "./status.mjs";

const base = { unpushed: 0, branch: "worktree-core-722-x", ticket: "CORE-722", ahead: 0, behind: 0, pushed: true, dirty: false, ci: "success", pr: null, marker: true, markerIndexed: true };

test("@CORE-722 AC1 the ticket key comes from the branch name", () => {
  assert.equal(ticketOf("worktree-core-722-pnpm-status"), "CORE-722");
  assert.equal(ticketOf("neo-333-foo"), "NEO-333");
  assert.equal(ticketOf("main-stuff"), null);
});

test("@CORE-722 AC2 the screen shows push state, vs dev, tree, CI and PR", () => {
  const out = format({ ...base, ahead: 2, behind: 1, dirty: true, pushed: false, ci: "failure", pr: "https://x/pull/1" });
  assert.match(out, /2 ahead, 1 behind \(not pushed\)/);
  assert.match(out, /uncommitted changes/);
  assert.match(out, /failure/);
  assert.match(out, /https:\/\/x\/pull\/1/);
});

test("@CORE-722 AC3 it names the next step in order", () => {
  assert.equal(nextStep({ ...base, dirty: true }), "commit your changes");
  assert.equal(nextStep({ ...base, unpushed: 1 }), "git push");
  assert.equal(nextStep({ ...base, ci: "in_progress" }), "wait for CI (one ci-wait per push)");
  assert.match(nextStep({ ...base, ci: "failure" }), /fix CI/);
  assert.match(nextStep({ ...base, markerIndexed: false }), /publish the Artifact/);
  assert.equal(nextStep({ ...base, ahead: 3 }), "pnpm pr:open", "commits ahead of dev but already pushed need no push");
  assert.equal(nextStep(base), "pnpm pr:open");
  assert.equal(nextStep({ ...base, pr: "u" }), "Łukasz merges the PR");
  assert.match(nextStep({ ...base, branch: "dev" }), /shared branch/);
});
