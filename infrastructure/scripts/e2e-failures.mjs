#!/usr/bin/env node
// e2e-failures — one readable report of the failed e2e tests (CORE-763).
//
//   node infrastructure/scripts/e2e-failures.mjs <report.json|dir> [...] [--expect N]
//     → markdown on stdout (and $GITHUB_STEP_SUMMARY): the failed test names + the run link.
//       A directory is searched for e2e-report.json files (one per shard).
//
// The shards run in parallel; this merges their Playwright JSON reports so a failure is
// one comment with test names instead of 30 minutes of silence. English only (CLAUDE.md).

import { appendFileSync, existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** Tests per status in Playwright JSON reports: "<file> › <titles> [<project>]". */
export function failedTests(reports) {
  const failed = [];
  const flaky = [];
  /** First line of the error of each failed test, so the report says why, not only which. */
  const errors = {};
  const walk = (suite, titles) => {
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests ?? []) {
        const name = `${spec.file ?? suite.file} › ${[...titles, spec.title].join(" › ")} [${t.projectName}]`;
        if (t.status === "unexpected") {
          failed.push(name);
          const msg = t.results?.map((r) => r.error?.message ?? r.errors?.[0]?.message).find(Boolean);
          if (msg) errors[name] = msg.replace(/\u001b\[[0-9;]*m/g, "").split("\n").find((l) => l.trim()).trim().slice(0, 200);
        }
        else if (t.status === "flaky") flaky.push(name);
      }
    }
    for (const child of suite.suites ?? []) walk(child, child.title && child.title !== child.file ? [...titles, child.title] : titles);
  };
  for (const report of reports) for (const s of report.suites ?? []) walk(s, []);
  return { failed, flaky, errors };
}

/**
 * One line per failed test, "e2e-failed: <test> | <first error line>". Printed into the failing
 * step's own log, so `gh run view --log-failed` (ci-status.mjs, the quality gate, the CI handoff)
 * carries test names plus the reason without opening a trace (CORE-763).
 */
export function logLines({ failed, errors = {} }) {
  return failed.map((t) => `e2e-failed: ${t}${errors[t] ? ` | ${errors[t]}` : ""}`);
}

export function renderReport({ failed, flaky, errors = {}, missing = 0, missingShards = [] }, runUrl) {
  const lines = [];
  if (failed.length) {
    lines.push(`### ${failed.length} e2e test(s) failed`, "");
    for (const t of failed) lines.push(`- ${t}`, ...(errors[t] ? [`  - ${errors[t]}`] : []));
  } else if (missing) {
    // No test failed in a report, but a shard never wrote one: the run broke before or during the tests.
    lines.push("### e2e did not complete");
  } else {
    lines.push("### No failed e2e tests in the reports");
  }
  if (missing) {
    const which = missingShards.length ? ` (shard ${missingShards.join(", ")})` : "";
    lines.push("", `${missing} shard(s) produced no report${which}: setup failed, it crashed or hit the timeout. Its tests are NOT covered; open the log.`);
  }
  if (flaky.length) lines.push("", "Passed only on a retry (flaky):", ...flaky.map((t) => `- ${t}`));
  lines.push("", `[Full log](${runUrl})`);
  return lines.join("\n");
}

function reportFiles(arg) {
  if (!existsSync(arg)) return [];
  if (!statSync(arg).isDirectory()) return [arg];
  return readdirSync(arg, { recursive: true, encoding: "utf-8" })
    .filter((f) => f.endsWith("e2e-report.json"))
    .map((f) => join(arg, f));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const i = args.indexOf("--expect");
  const expect = i >= 0 ? Number(args.splice(i, 2)[1]) : 0;
  const logMode = args.includes("--log");
  const files = args.filter((a) => a !== "--log").flatMap(reportFiles);
  const runUrl = `${process.env.GITHUB_SERVER_URL ?? "https://github.com"}/${process.env.GITHUB_REPOSITORY ?? ""}/actions/runs/${process.env.GITHUB_RUN_ID ?? ""}`;
  // A report that is not valid JSON (killed mid-write) counts as missing, never as green.
  const reports = [];
  const seen = new Set();
  for (const f of files) {
    try {
      reports.push(JSON.parse(readFileSync(f, "utf-8")));
      const n = /e2e-report-(\d+)/.exec(f)?.[1];
      if (n) seen.add(Number(n));
    } catch {
      /* counted as missing below */
    }
  }
  const missingShards = Array.from({ length: expect }, (_, k) => k + 1).filter((n) => !seen.has(n));
  const missing = Math.max(missingShards.length, expect - reports.length, 0);
  if (logMode) {
    const r = failedTests(reports);
    const lines = logLines(r);
    console.log(lines.length ? lines.join("\n") : "e2e-failed: (no failed test in this shard's report; see the step above)");
    process.exit(0);
  }
  const md = renderReport({ ...failedTests(reports), missing, missingShards: seen.size ? missingShards : [] }, runUrl);
  console.log(md);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${md}\n`);
}
