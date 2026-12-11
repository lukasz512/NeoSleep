// node --test — flake-report.mjs (CORE-58).
import { test } from "node:test";
import assert from "node:assert/strict";
import { flakeRows, flakeMarkdown, classify, mergeRows } from "./flake-report.mjs";

// Playwright JSON reporter shape: nested suites → specs → tests (one per project) → results
// (one per repeat/retry).
const report = {
  suites: [
    {
      title: "dialog-header.spec.ts",
      file: "dialog-header.spec.ts",
      specs: [
        {
          title: "confirm dialog spacing",
          file: "dialog-header.spec.ts",
          line: 110,
          tests: [
            { projectName: "webkit", results: [{ status: "passed" }, { status: "failed" }, { status: "passed" }] },
            { projectName: "webkit", results: [{ status: "failed" }] },
            { projectName: "chromium", results: [{ status: "passed" }, { status: "passed" }] },
          ],
        },
      ],
      suites: [
        {
          title: "nested",
          specs: [
            {
              title: "stable test",
              file: "dialog-header.spec.ts",
              line: 20,
              tests: [{ projectName: "firefox", results: [{ status: "passed" }, { status: "skipped" }] }],
            },
          ],
        },
      ],
    },
  ],
};

test("counts runs and failures per test and engine, repeats merged, skips ignored", () => {
  const rows = flakeRows(report);
  const webkit = rows.find((r) => r.project === "webkit");
  assert.deepEqual(
    { runs: webkit.runs, failures: webkit.failures, test: webkit.test },
    { runs: 4, failures: 2, test: "dialog-header.spec.ts:110 › confirm dialog spacing" },
  );
  assert.equal(rows.find((r) => r.project === "chromium").failures, 0);
  assert.equal(rows.find((r) => r.project === "firefox").runs, 1);
});

test("failing rows come first; the markdown says clearly when nothing failed", () => {
  const rows = flakeRows(report);
  assert.equal(rows[0].project, "webkit");
  assert.match(flakeMarkdown(rows), /\| dialog-header\.spec\.ts:110 › confirm dialog spacing \| webkit \| 2 \/ 4 \| 50% \|/);
  const clean = flakeRows({ suites: [{ specs: [{ title: "t", file: "a.spec.ts", line: 1, tests: [{ projectName: "webkit", results: [{ status: "passed" }] }] }] }] });
  assert.match(flakeMarkdown(clean), /No failures: 1 runs/);
});

const pair = (results, project = "webkit", title = "t") => ({
  suites: [{ specs: [{ title, file: "a.spec.ts", line: 1, tests: [{ projectName: project, results: results.map((status) => ({ status })) }] }] }],
});

test("@CORE-450 AC3 a pair that failed on every run is always, on some runs intermittent", () => {
  assert.equal(classify(flakeRows(pair(["failed", "failed", "failed"]))[0]), "always");
  assert.equal(classify(flakeRows(pair(["passed", "failed", "passed"]))[0]), "intermittent");
  assert.equal(classify(flakeRows(pair(["passed", "passed"]))[0]), "pass");
});

test("@CORE-450 AC3 the markdown lists always-fails and flakes in separate sections", () => {
  const md = flakeMarkdown(mergeRows(flakeRows(pair(["failed", "failed"], "webkit", "broken")), flakeRows(pair(["passed", "failed"], "firefox", "flaky"))));
  assert.match(md, /#### Always fails \(1\)[\s\S]*broken/);
  assert.match(md, /#### Fails sometimes \(1\)[\s\S]*flaky/);
});

test("@CORE-450 AC2 the legs of one hunt are merged per test and engine", () => {
  const rows = mergeRows(flakeRows(pair(["passed", "failed"])), flakeRows(pair(["passed"])));
  assert.deepEqual({ runs: rows[0].runs, failures: rows[0].failures }, { runs: 3, failures: 1 });
});

test("timedOut and interrupted count as failures", () => {
  const rows = flakeRows({ suites: [{ specs: [{ title: "t", file: "a.spec.ts", line: 1, tests: [{ projectName: "webkit", results: [{ status: "timedOut" }, { status: "interrupted" }, { status: "passed" }] }] }] }] });
  assert.equal(rows[0].failures, 2);
});
