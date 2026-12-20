// CORE-684 CI-red autopilot. Run: node --test infrastructure/scripts/ci-autopilot.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { classify, decide, runAutopilot, loadQuarantine, verdictLine } from "./ci-autopilot.mjs";

const SPEC = "[webkit] › e2e/search-phone-dock.spec.ts:57:3 › dock opens";
const fresh = () => join(mkdtempSync(join(tmpdir(), "autopilot-")), "CORE-684.json");
const status = (over = {}) => ({ sha: "abc1234", runId: 9, runUrl: "https://x/run/9", failures: [SPEC], failedRuns: 1, ...over });
const harness = (markerFile, over = {}) => {
  const calls = { gh: [], comments: [], moves: [] };
  const args = {
    status: status(),
    branchFiles: ["apps/api/src/other.ts"],
    devFailures: () => [],
    quarantine: [],
    markerFile,
    gh: (a) => calls.gh.push(a),
    comment: (t) => calls.comments.push(t),
    move: (to) => calls.moves.push(to),
    now: () => "2026-12-20T10:00:00.000Z",
    ...over,
  };
  return { calls, run: () => runAutopilot(args) };
};

test("@CORE-684 AC1 a red run is classified and the classification is written to the marker", () => {
  const marker = fresh();
  writeFileSync(marker, JSON.stringify({ ticket: "CORE-684" }));
  const touching = harness(marker, { branchFiles: ["apps/pwa/e2e/search-phone-dock.spec.ts"] }).run();
  assert.equal(touching.classification, "branch-caused");
  assert.match(touching.evidence.join("\n"), /touches the branch diff/);
  const saved = JSON.parse(readFileSync(marker, "utf-8"));
  assert.equal(saved.ciAutopilot.classification, "branch-caused");
  assert.equal(saved.ticket, "CORE-684", "other marker keys survive");

  const onDev = classify({ failures: [SPEC], branchFiles: [], devFailures: [SPEC] });
  assert.equal(onDev.classification, "red-on-dev");
  assert.equal(classify({ failures: [SPEC], branchFiles: [], devFailures: [] }).classification, "flake");
  assert.equal(classify({ failures: [], failedSteps: ["lint"], branchFiles: [], devFailures: null }).classification, "branch-caused");
});

test("@CORE-684 AC2 a flake gets one rerun and no escalation; the second red is reclassified, not rerun", () => {
  const marker = fresh();
  const first = harness(marker);
  const entry = first.run();
  assert.equal(entry.action, "rerun");
  assert.deepEqual(first.calls.gh, [["run", "rerun", "9", "--failed"]]);

  const second = harness(marker);
  const again = second.run();
  assert.equal(again.classification, "branch-caused", "still red after the rerun");
  assert.equal(again.action, "fix");
  assert.deepEqual(second.calls.gh, [], "no second rerun");
  assert.notEqual(again.action, "escalate");
});

test("@CORE-684 AC2 a quarantine entry needs a ticket and never skips the test", () => {
  const file = join(mkdtempSync(join(tmpdir(), "quarantine-")), "q.json");
  writeFileSync(file, JSON.stringify({ tests: [{ test: "dock opens", ticket: "CORE-700" }, { test: "no ticket" }] }));
  assert.deepEqual(loadQuarantine(file), [{ test: "dock opens", ticket: "CORE-700" }]);
  const result = classify({ failures: [SPEC], branchFiles: [], devFailures: [], quarantine: loadQuarantine(file) });
  assert.equal(result.classification, "flake");
  assert.match(result.evidence.join("\n"), /quarantine list/);
});

test("@CORE-684 AC3 a branch-caused red is a counted fix attempt inside the limit", () => {
  assert.deepEqual(decide({ classification: "branch-caused", failedRuns: 1, maxFixAttempts: 2, autopilot: {} }), {
    action: "fix", attempt: 1, of: 2, reason: "branch-caused: fix attempt 1 of 2",
  });
  assert.equal(decide({ classification: "branch-caused", failedRuns: 2, maxFixAttempts: 2, autopilot: {} }).attempt, 2);
  const last = decide({ classification: "branch-caused", failedRuns: 2, maxFixAttempts: 2, autopilot: { ciFixerOnLastAttempt: true } });
  assert.equal(last.action, "fix-agent", "the ci-fixer switch only changes the last attempt");
  assert.equal(decide({ classification: "branch-caused", failedRuns: 1, maxFixAttempts: 2, autopilot: { ciFixerOnLastAttempt: true } }).action, "fix");
});

test("@CORE-684 AC4 spent attempts escalate with the evidence", () => {
  const marker = fresh();
  const h = harness(marker, { status: status({ failedRuns: 3 }), branchFiles: ["apps/pwa/e2e/search-phone-dock.spec.ts"] });
  const entry = h.run();
  assert.equal(entry.action, "escalate");
  assert.ok(entry.escalatedAt);
  assert.match(h.calls.comments[0], /escalated to Łukasz/);
  assert.match(h.calls.comments[0], /touches the branch diff/);
  assert.match(h.calls.comments[0], /https:\/\/x\/run\/9/);
  assert.deepEqual(h.calls.moves, ["needs_review"], "the ticket leaves Building per ci-autofix.json");
  const fixing = harness(fresh(), { branchFiles: ["apps/pwa/e2e/search-phone-dock.spec.ts"] });
  fixing.run();
  assert.deepEqual(fixing.calls.moves, [], "a fix attempt does not move the ticket");
});

test("@CORE-684 AC5 every outcome leaves one board comment that starts with the verdict line", () => {
  for (const [dev, files, expected] of [
    [[SPEC], [], /^CI red: red on dev too/],
    [[], [], /^CI red: flake → rerunning once/],
    [[], ["apps/pwa/e2e/search-phone-dock.spec.ts"], /^CI red: my diff → fix attempt 1\/2/],
  ]) {
    const h = harness(fresh(), { devFailures: () => dev, branchFiles: files });
    h.run();
    assert.equal(h.calls.comments.length, 1);
    assert.match(h.calls.comments[0], expected);
  }
  assert.equal(verdictLine({ classification: "red-on-dev", action: "note" }), "CI red: red on dev too → no fix needed here");
});
