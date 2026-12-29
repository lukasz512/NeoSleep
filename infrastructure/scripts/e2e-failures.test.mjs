// e2e-failures — one readable report of the failed e2e tests (CORE-763).
import { test } from "node:test";
import assert from "node:assert/strict";
import { failedTests, logLines, renderReport } from "./e2e-failures.mjs";

const spec = (title, status, projectName = "chromium", file = "a.spec.ts") => ({ title, file, tests: [{ status, projectName }] });
const shard1 = { suites: [{ title: "a.spec.ts", file: "a.spec.ts", specs: [spec("opens", "unexpected"), spec("ok", "expected"), spec("racy", "flaky")] }] };
const shard2 = { suites: [{ title: "b.spec.ts", file: "b.spec.ts", specs: [spec("saves", "unexpected", "webkit", "b.spec.ts")] }] };

test("@CORE-763 AC3 failed tests from every shard are listed by name, flaky ones apart", () => {
  const r = failedTests([shard1, shard2]);
  assert.deepEqual(r.failed, ["a.spec.ts › opens [chromium]", "b.spec.ts › saves [webkit]"]);
  assert.deepEqual(r.flaky, ["a.spec.ts › racy [chromium]"]);
});

test("@CORE-763 AC3 the report names each failed test and links the log; a green run says so", () => {
  const url = "https://github.com/o/r/actions/runs/1";
  const md = renderReport(failedTests([shard1, shard2]), url);
  assert.match(md, /2 e2e test\(s\) failed/);
  assert.match(md, /- a\.spec\.ts › opens \[chromium\]/);
  assert.match(md, /\(https:\/\/github\.com\/o\/r\/actions\/runs\/1\)/);
  assert.match(renderReport({ failed: [], flaky: [] }, url), /no failed e2e tests/i);
});

test("@CORE-763 AC3 a shard that died before writing a report is called out, not silently green", () => {
  assert.match(renderReport({ failed: [], flaky: [], missing: 1 }, "u"), /1 shard\(s\) produced no report/);
});

test("@CORE-763 AC3 each failed test carries the first line of its error", () => {
  const withError = { suites: [{ title: "a.spec.ts", file: "a.spec.ts", specs: [{ title: "opens", file: "a.spec.ts", tests: [{ status: "unexpected", projectName: "chromium", results: [{ error: { message: "\u001b[31mError: expect(locator).toBeVisible()\u001b[39m\nTimeout 5000ms" } }] }] }] }] };
  const r = failedTests([withError]);
  assert.equal(r.errors["a.spec.ts › opens [chromium]"], "Error: expect(locator).toBeVisible()");
  assert.match(renderReport(r, "u"), /- a\.spec\.ts › opens \[chromium\]\n  - Error: expect/);
});

test("@CORE-763 AC3 when every shard is missing the heading says e2e did not complete, not 'no failures'", () => {
  const md = renderReport({ failed: [], flaky: [], missing: 4, missingShards: [1, 2, 3, 4] }, "u");
  assert.match(md, /e2e did not complete/);
  assert.doesNotMatch(md, /No failed e2e tests/);
  assert.match(md, /shard 1, 2, 3, 4/);
});

test("@CORE-763 AC3 the failing step logs one parseable line per failed test with its reason", () => {
  const r = { failed: ["a.spec.ts › opens [chromium]", "b.spec.ts › x [webkit]"], flaky: [], errors: { "a.spec.ts › opens [chromium]": "Error: boom" } };
  assert.deepEqual(logLines(r), ["e2e-failed: a.spec.ts › opens [chromium] | Error: boom", "e2e-failed: b.spec.ts › x [webkit]"]);
});
