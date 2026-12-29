#!/usr/bin/env node
// ci-red-summary — on a red CI run, writes the failing tests and failed steps to the run's
// summary page (CORE-775), so nobody has to scroll the raw log. Runs in ci.yml as the last job.
//
//   env: GITHUB_RUN_ID, GITHUB_REPOSITORY, GH_TOKEN, GITHUB_STEP_SUMMARY
//   node infrastructure/scripts/ci-red-summary.mjs [--run <id>]
//
// Never fails the build: a summary that cannot be built is a warning. English only (CLAUDE.md).

import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseFailures } from "./ci-status.mjs";

/** The markdown shown on the run page. `jobs` = [{name, failedSteps[]}] from the run's failed jobs. */
export function summaryMarkdown({ failures, jobs }) {
  if (!failures.length && !jobs.length) return "";
  const lines = ["## Red CI: what failed", ""];
  for (const job of jobs) lines.push(`- **${job.name}**: ${job.failedSteps.length ? job.failedSteps.join(", ") : "failed"}`);
  if (failures.length) {
    lines.push("", "### Failing tests", "", ...failures.map((f) => `- \`${f}\``));
  }
  return `${lines.join("\n")}\n`;
}

/** Failed jobs and their failed steps from `gh run view --json jobs`. */
export function failedJobs(runJson) {
  return (runJson.jobs ?? [])
    .filter((j) => j.conclusion === "failure")
    .map((j) => ({ name: j.name, failedSteps: (j.steps ?? []).filter((s) => s.conclusion === "failure").map((s) => s.name) }));
}

const gh = (args) => execFileSync("gh", args, { encoding: "utf-8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });

export function main(env = process.env, write = (text) => appendFileSync(env.GITHUB_STEP_SUMMARY, text), ghImpl = gh) {
  const run = env.GITHUB_RUN_ID;
  if (!run) throw new Error("GITHUB_RUN_ID is not set");
  const repo = env.GITHUB_REPOSITORY ? ["--repo", env.GITHUB_REPOSITORY] : [];
  const jobs = failedJobs(JSON.parse(ghImpl(["run", "view", run, ...repo, "--json", "jobs"])));
  let failures = [];
  try {
    failures = parseFailures(ghImpl(["run", "view", run, ...repo, "--log-failed"]));
  } catch (err) {
    console.log(`::warning::could not read the failed log (${err.message.split("\n")[0]})`);
  }
  const md = summaryMarkdown({ failures, jobs });
  if (md) write(md);
  return md;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    main();
  } catch (err) {
    console.log(`::warning::ci-red-summary: ${err.message}`);
  }
}
