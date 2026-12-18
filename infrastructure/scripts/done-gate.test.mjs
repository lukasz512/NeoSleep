import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CHECKLIST, evaluate, commitOrder, isDocsOnly } from "./done-gate.mjs";

const good = {
  storyAcs: true,
  acsTested: true,
  changedFiles: ["apps/api/src/a.ts", "apps/api/src/a.spec.ts"],
  newTest: true,
  redOnBase: true,
  testCommitFirst: true,
  testsGreen: true,
  ciGreen: true,
  reviewed: true,
  openAlerts: 0,
  handover: true,
  openDecisions: 0,
  landed: true,
  devVerified: true,
  labels: [],
};
const ids = (r) => r.missing.map((m) => m.id);

test("@CORE-388 AC1 a complete change passes with no gaps", () => {
  assert.deepEqual(evaluate(good), { ok: true, missing: [] });
});

test("@CORE-388 AC1 missing items listed, status unchanged", () => {
  const r = evaluate({ ...good, ciGreen: false, reviewed: false, handover: false });
  assert.equal(r.ok, false);
  assert.deepEqual(ids(r).sort(), ["handover", "reviewed", "tests_green"]);
  assert.ok(r.missing.every((m) => m.text.length > 0));
});

test("@CORE-388 AC1 docs-only diff passes without test file", () => {
  const r = evaluate({ ...good, changedFiles: ["docs/a.md", "CLAUDE.md"], newTest: false, redOnBase: null, testCommitFirst: null });
  assert.equal(r.ok, true);
  assert.equal(isDocsOnly(["docs/a.md"]), true);
  assert.equal(isDocsOnly(["docs/a.md", "apps/x.ts"]), false);
});

test("@CORE-388 AC1 hold label refuses close", () => {
  assert.deepEqual(ids(evaluate({ ...good, labels: ["hold"] })), ["no_hold"]);
});

test("@CORE-388 AC1 readers share done-checklist.json", () => {
  const file = JSON.parse(readFileSync(new URL("../../.claude/done-checklist.json", import.meta.url), "utf-8"));
  assert.equal(CHECKLIST.items.length, 7);
  assert.deepEqual(CHECKLIST, file);
  assert.deepEqual(CHECKLIST.items.map((i) => i.id), ["story_acs", "new_test", "tests_green", "reviewed", "handover", "landed", "no_hold"]);
});

test("@CORE-388 AC1 open alerts or decisions are gaps", () => {
  assert.deepEqual(ids(evaluate({ ...good, openAlerts: 2 })), ["reviewed"]);
  assert.deepEqual(ids(evaluate({ ...good, openDecisions: 1 })), ["handover"]);
  assert.deepEqual(ids(evaluate({ ...good, devVerified: false })), ["landed"]);
});

test("@CORE-388 AC2 a test that passes on the base code is not red first", () => {
  assert.deepEqual(ids(evaluate({ ...good, redOnBase: false })), ["new_test"]);
});

test("@CORE-388 AC2 test commit must precede the code commit", () => {
  assert.deepEqual(ids(evaluate({ ...good, testCommitFirst: false })), ["new_test"]);
  const commits = [
    { sha: "a", files: ["apps/x.spec.ts"] },
    { sha: "b", files: ["apps/x.ts"] },
  ];
  assert.equal(commitOrder(commits), true);
  assert.equal(commitOrder([...commits].reverse()), false);
  assert.equal(commitOrder([{ sha: "c", files: ["apps/x.ts", "apps/x.spec.ts"] }]), true);
  assert.equal(commitOrder([{ sha: "c", files: ["apps/x.ts"] }]), false);
});
