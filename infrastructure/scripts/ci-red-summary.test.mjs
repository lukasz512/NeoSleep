import { test } from "node:test";
import assert from "node:assert/strict";
import { failedJobs, main, summaryMarkdown } from "./ci-red-summary.mjs";

const RUN = { jobs: [
  { name: "test", conclusion: "failure", steps: [{ name: "Test — api", conclusion: "success" }, { name: "Test — pwa e2e (blocking)", conclusion: "failure" }] },
  { name: "tooling", conclusion: "success", steps: [] },
] };

test("failedJobs keeps only failed jobs with their failed steps (CORE-775)", () => {
  assert.deepEqual(failedJobs(RUN), [{ name: "test", failedSteps: ["Test — pwa e2e (blocking)"] }]);
});

test("summaryMarkdown lists the failed jobs and the failing tests (CORE-775)", () => {
  const md = summaryMarkdown({ failures: ["[webkit] › e2e/x.spec.ts:5:3 › opens"], jobs: failedJobs(RUN) });
  assert.match(md, /\*\*test\*\*: Test — pwa e2e/);
  assert.match(md, /### Failing tests/);
  assert.match(md, /`\[webkit\] › e2e\/x\.spec\.ts:5:3 › opens`/);
});

test("summaryMarkdown is empty when nothing failed (CORE-775)", () => {
  assert.equal(summaryMarkdown({ failures: [], jobs: [] }), "");
});

test("main writes the summary from the run's jobs and failed log (CORE-775)", () => {
  let written = "";
  const ghImpl = (args) => (args.includes("--json") ? JSON.stringify(RUN) : "test\tstep\t2026-12-29T10:00:00.000Z FAIL  src/a.spec.ts > suite > case\n");
  main({ GITHUB_RUN_ID: "1", GITHUB_REPOSITORY: "o/r" }, (t) => (written += t), ghImpl);
  assert.match(written, /src\/a\.spec\.ts > suite > case/);
});

test("main survives an unreadable failed log (CORE-775)", () => {
  let written = "";
  const ghImpl = (args) => {
    if (args.includes("--json")) return JSON.stringify(RUN);
    throw new Error("log expired");
  };
  main({ GITHUB_RUN_ID: "1" }, (t) => (written += t), ghImpl);
  assert.match(written, /Red CI/);
});
