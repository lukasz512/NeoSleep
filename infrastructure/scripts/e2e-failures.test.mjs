// e2e-failures — one readable report of the failed e2e tests (CORE-763).
import { test } from "node:test";
import assert from "node:assert/strict";
import { failedTests, renderReport } from "./e2e-failures.mjs";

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
