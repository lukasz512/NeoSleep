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
  const walk = (suite, titles) => {
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests ?? []) {
        const name = `${spec.file ?? suite.file} › ${[...titles, spec.title].join(" › ")} [${t.projectName}]`;
        if (t.status === "unexpected") failed.push(name);
        else if (t.status === "flaky") flaky.push(name);
      }
    }
    for (const child of suite.suites ?? []) walk(child, child.title && child.title !== child.file ? [...titles, child.title] : titles);
  };
  for (const report of reports) for (const s of report.suites ?? []) walk(s, []);
  return { failed, flaky };
}

export function renderReport({ failed, flaky, missing = 0 }, runUrl) {
  const lines = [];
  if (failed.length) {
    lines.push(`### ${failed.length} e2e test(s) failed`, "", ...failed.map((t) => `- ${t}`));
  } else {
    lines.push("### No failed e2e tests in the reports");
  }
  if (missing) lines.push("", `${missing} shard(s) produced no report (crashed or timed out): open the log.`);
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
  const files = args.flatMap(reportFiles);
  const runUrl = `${process.env.GITHUB_SERVER_URL ?? "https://github.com"}/${process.env.GITHUB_REPOSITORY ?? ""}/actions/runs/${process.env.GITHUB_RUN_ID ?? ""}`;
  const md = renderReport({ ...failedTests(files.map((f) => JSON.parse(readFileSync(f, "utf-8")))), missing: Math.max(0, expect - files.length) }, runUrl);
  console.log(md);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${md}\n`);
}
