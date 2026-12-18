// CORE-497: the Definition of Done is proven by tools, not typed into a marker.
// Run: node --test infrastructure/scripts/dod-evidence.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { recordCi, waitForCi } from "./ci-wait.mjs";
import { mergeGitFacts, redOnBaseVerdict } from "./done-gate.mjs";

const noWait = async () => {};

test("a network error while polling is retried, not reported as red", async () => {
  let calls = 0;
  const check = () => {
    calls += 1;
    if (calls < 3) throw new Error("error connecting to api.github.com");
    return { state: "success" };
  };
  const status = await waitForCi({ check, wait: noWait, pollMs: 1, maxMs: 60_000 });
  assert.equal(status.state, "success");
  assert.equal(calls, 3);
});

test("a persistent network error gives up as error (exit 2), never as failure", async () => {
  const check = () => {
    throw new Error("error connecting to api.github.com");
  };
  const status = await waitForCi({ check, wait: noWait, pollMs: 1, maxMs: 60_000 });
  assert.equal(status.state, "error");
});

test("recordCi writes testsGreen and ciGreen into the marker on success only", () => {
  const file = join(mkdtempSync(join(tmpdir(), "marker-")), "CORE-1.json");
  writeFileSync(file, JSON.stringify({ keep: 1 }));
  recordCi(file, { state: "failure" }, "abc");
  assert.deepEqual(JSON.parse(readFileSync(file, "utf-8")), { keep: 1 });
  recordCi(file, { state: "success" }, "abc");
  assert.deepEqual(JSON.parse(readFileSync(file, "utf-8")), { keep: 1, testsGreen: true, ciGreen: true, ciSha: "abc" });
});

test("an empty diff after the merge falls back to the frozen facts", () => {
  const frozen = { changedFiles: ["a.ts", "a.spec.ts"], newTest: true, testCommitFirst: true };
  assert.deepEqual(mergeGitFacts({ changedFiles: [], newTest: false, testCommitFirst: false }, frozen), frozen);
});

test("a live diff wins over frozen facts", () => {
  const live = { changedFiles: ["b.ts"], newTest: false, testCommitFirst: false };
  assert.deepEqual(mergeGitFacts(live, { changedFiles: ["a.ts"], newTest: true, testCommitFirst: true }), live);
});

test("no frozen facts keeps the live ones", () => {
  const live = { changedFiles: [], newTest: false, testCommitFirst: false };
  assert.deepEqual(mergeGitFacts(live, undefined), live);
});

test("red on base is proven only when the new tests ran and failed on the old code", () => {
  assert.equal(redOnBaseVerdict({ exitCode: 1, ran: true }), true);
  assert.equal(redOnBaseVerdict({ exitCode: 0, ran: true }), false);
  assert.equal(redOnBaseVerdict({ exitCode: 1, ran: false }), false);
});
