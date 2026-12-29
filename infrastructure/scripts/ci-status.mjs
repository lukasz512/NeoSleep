#!/usr/bin/env node
// ci-status — the CI verdict for one branch HEAD, shared by every CI fix loop
// (NEO-182): the session's Stop hook (quality-gate.sh), the GitHub handoff
// (ci-failure-handoff.mjs) and the nightly board worker. Rules come from
// .claude/ci-autofix.json. Needs the `gh` CLI (authenticated, or GH_TOKEN).
//
//   node infrastructure/scripts/ci-status.mjs [--branch <b>] [--sha <sha>] [--repo owner/name]
//     → prints JSON: { state: none|pending|success|failure, runId, runUrl, failures[],
//        failedSteps[], failedRuns, maxFixAttempts, exhausted, allowedFixScope }
//        or { state: "rate_limited", until } while GitHub refuses (CORE-128)
//   Answers are cached for all worktrees in .claude/local/gh-cache.json (gh-cache.mjs).
//   To wait for a run, use ci-wait.mjs (one call a minute), never `gh run watch`.
//   … --comment   → prints the markdown comment (PR + board ticket use the same text)
//
// English only (CLAUDE.md). No dependencies beyond Node.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { cacheGet, cacheSet, defaultCachePath, isRateLimitError, noteRateLimit, rateLimitedUntil } from "./gh-cache.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const RULES = JSON.parse(readFileSync(join(HERE, "../../.claude/ci-autofix.json"), "utf-8"));

const MAX_FAILURES = 30;
// ANSI colour codes and GitHub's "<job>\t<step>\t<timestamp> " log prefix.
const ANSI = /\x1b\[[0-9;]*m/g;
const LOG_PREFIX = /^[^\t]*\t[^\t]*\t\d{4}-\d{2}-\d{2}T[\d:.]+Z ?/;

const E2E_FAILED = "\u0000e2e:";

/**
 * Failing test names out of `gh run view --log-failed` text: Playwright's
 * end-of-run list ("[webkit] › e2e/x.spec.ts:57:3 › title") and Vitest's
 * "FAIL  src/x.spec.ts > suite > test" lines. Deduplicated, capped.
 */
export function parseFailures(log) {
  const out = new Set();
  let inPlaywrightList = false;
  for (const raw of log.split("\n")) {
    const line = raw.replace(ANSI, "").replace(LOG_PREFIX, "").replace(/^##\[\w+\]/, "");
    if (/^\s*\d+ failed\s*$/.test(line)) { inPlaywrightList = true; continue; }
    if (inPlaywrightList) {
      const m = /^\s+(\[[a-z]+\] › .+?)\s*$/.exec(line);
      if (m) { out.add(m[1]); continue; }
      if (/^\s*\d+ (flaky|skipped|passed|did not run)/.test(line) || line.trim() === "") inPlaywrightList = false;
    }
    const e = /^\s*e2e-failed: (.+?)\s*$/.exec(line);
    if (e) { out.add(E2E_FAILED + e[1]); continue; }
    const v = /^\s*(?:FAIL|×)\s+(\S+\.(?:spec|test)\.[cm]?[jt]sx?.*?)\s*(?:\d+ms)?$/.exec(line);
    if (v) out.add(v[1].replace(/\s+\[.*?\]$/, ""));
  }
  // CORE-763: the e2e step prints its own "e2e-failed: <test> | <error>" lines (e2e-failures.mjs
  // --log); they carry the reason, so they replace the bare Playwright list for the same tests.
  const all = [...out];
  const withReason = all.filter((f) => f.startsWith(E2E_FAILED)).map((f) => f.slice(E2E_FAILED.length));
  if (!withReason.length) return all.slice(0, MAX_FAILURES);
  // Keep other runners' failures (Vitest); drop only the bare Playwright list, now covered.
  return [...withReason, ...all.filter((f) => !f.startsWith(E2E_FAILED) && !f.startsWith("["))].slice(0, MAX_FAILURES);
}

/**
 * The verdict for `sha` from the branch's CI runs (newest first, as gh lists
 * them). Cancelled runs are ignored (a newer push of the same branch cancels
 * the older one), and so are skipped ones. `failedRuns` counts distinct
 * commits whose CI went red: the first red is the original push, every one
 * after it a failed fix attempt, so the loop is exhausted once
 * failedRuns > maxFixAttempts.
 */
export function verdict(runs, sha, maxFixAttempts = RULES.maxFixAttempts) {
  const live = runs.filter((r) => r.conclusion !== "cancelled" && r.conclusion !== "skipped");
  const forSha = live.filter((r) => r.headSha.startsWith(sha));
  const failedShas = new Set(live.filter((r) => r.status === "completed" && r.conclusion === "failure").map((r) => r.headSha));
  // Every live run on the commit counts (CORE-98): a red push run is not hidden by
  // a newer green twin — e.g. the PR run whose jobs ci.yml skips for work branches.
  const failed = forSha.find((r) => r.status === "completed" && r.conclusion !== "success");
  const latest = failed ?? forSha[0];
  let state = "none";
  if (failed) state = "failure";
  else if (forSha.some((r) => r.status !== "completed")) state = "pending";
  else if (latest) state = "success";
  const failedRuns = failedShas.size;
  return {
    state,
    runId: latest?.databaseId ?? null,
    runUrl: latest?.url ?? null,
    failedRuns,
    maxFixAttempts,
    exhausted: state === "failure" && failedRuns > maxFixAttempts,
  };
}

export function commentBody(status) {
  const lines = [RULES.commentMarker, `### CI failed on \`${status.branch}\` @ ${status.sha.slice(0, 7)}`];
  lines.push("", `Run: ${status.runUrl}`);
  if (status.failures.length) {
    lines.push("", "**Failing tests**", ...status.failures.map((f) => `- \`${f}\``));
  } else if (status.failedSteps.length) {
    lines.push("", "**Failing steps**", ...status.failedSteps.map((s) => `- ${s}`));
  }
  const attempt = Math.max(0, status.failedRuns - 1);
  if (status.exhausted) {
    lines.push("", `Stopped: still red after ${attempt} fix attempt(s) (limit ${status.maxFixAttempts}). Needs Łukasz.`);
  } else {
    lines.push("", `Fix attempt ${attempt + 1} of ${status.maxFixAttempts} — scope: ${RULES.allowedFixScope}`);
  }
  return lines.join("\n");
}

function runGh(args) {
  return execFileSync("gh", args, { encoding: "utf-8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 256 * 1024 * 1024 });
}

function git(args) {
  return execFileSync("git", args, { encoding: "utf-8", stdio: ["ignore", "pipe", "ignore"] }).trim();
}

/**
 * How long a verdict is reused before GitHub is asked again (CORE-128). Green is kept for
 * good. "pending" and "none" are what every waiting session polls, so one answer per minute
 * serves all of them. Red expires the same way (CORE-549): `gh run rerun` keeps the run id,
 * so a failed commit can still turn green.
 */
export const PENDING_TTL_MS = 60_000;
const ttlFor = (state) => (state === "success" ? null : PENDING_TTL_MS);

/**
 * `gh` and `cachePath` are injectable for tests. `cachePath: null` turns the cache off.
 * When GitHub is rate limiting, returns { state: "rate_limited", until } instead of
 * throwing, and every other session sees the same cooldown without calling GitHub.
 */
export function ciStatus({ branch, sha, repo, gh = runGh, cachePath = defaultCachePath(), now = Date.now() } = {}) {
  branch ??= git(["rev-parse", "--abbrev-ref", "HEAD"]);
  sha ??= git(["rev-parse", "HEAD"]);
  const key = `ci-status:${repo ?? ""}:${branch}@${sha}`;
  if (cachePath) {
    const cached = cacheGet(cachePath, key, now);
    if (cached) return cached;
    const until = rateLimitedUntil(cachePath, now);
    if (until) return { branch, sha, state: "rate_limited", until };
  }
  try {
    const status = fetchStatus({ branch, sha, repo, gh, cachePath, now });
    if (cachePath) cacheSet(cachePath, key, status, ttlFor(status.state), now);
    return status;
  } catch (err) {
    if (!isRateLimitError(err)) throw err;
    const until = cachePath ? noteRateLimit(cachePath, now) : null;
    return { branch, sha, state: "rate_limited", until };
  }
}

function fetchStatus({ branch, sha, repo, gh, cachePath, now }) {
  const repoArgs = repo ? ["--repo", repo] : [];
  const runs = JSON.parse(
    gh(["run", "list", ...repoArgs, "--workflow", RULES.workflow, "--branch", branch, "--limit", "40",
      "--json", "databaseId,headSha,status,conclusion,url,event,attempt"]),
  );
  const v = verdict(runs, sha);
  let details = { failures: [], failedSteps: [] };
  if (v.state === "failure" && v.runId) {
    // One attempt of a run never changes, so its log is read once (it is large).
    const attempt = runs.find((r) => r.databaseId === v.runId)?.attempt ?? 1;
    const key = `ci-failure:${repo ?? ""}:${v.runId}/${attempt}`;
    const cached = cachePath ? cacheGet(cachePath, key, now) : undefined;
    if (cached) details = cached;
    else {
      const { complete, ...read } = fetchFailure({ runId: v.runId, repoArgs, gh });
      details = read;
      if (complete && cachePath) cacheSet(cachePath, key, details, null, now);
    }
  }
  return { branch, sha, ...v, ...details, allowedFixScope: RULES.allowedFixScope };
}

/**
 * Failing test and step names of a red run. Logs can lag a few seconds behind the conclusion, so
 * `complete` says whether both reads got an answer. A failure outside tests has no test names.
 */
function fetchFailure({ runId, repoArgs, gh }) {
  let failures = [];
  let failedSteps = [];
  let complete = true;
  try {
    const log = gh(["run", "view", String(runId), ...repoArgs, "--log-failed"]);
    complete = log.trim() !== "";
    failures = parseFailures(log);
  } catch (err) {
    if (isRateLimitError(err)) throw err;
    complete = false;
  }
  try {
    const jobs = JSON.parse(gh(["run", "view", String(runId), ...repoArgs, "--json", "jobs"])).jobs ?? [];
    failedSteps = jobs.flatMap((j) => (j.steps ?? []).filter((s) => s.conclusion === "failure").map((s) => `${j.name} › ${s.name}`));
  } catch (err) {
    if (isRateLimitError(err)) throw err;
    complete = false;
  }
  return { failures, failedSteps, complete };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (name) => {
    const i = process.argv.indexOf(`--${name}`);
    return i > 0 ? process.argv[i + 1] : undefined;
  };
  const status = ciStatus({ branch: arg("branch"), sha: arg("sha"), repo: arg("repo") });
  process.stdout.write(process.argv.includes("--comment") ? commentBody(status) + "\n" : JSON.stringify(status) + "\n");
}
