#!/usr/bin/env node
// board-verify — the post-landing check for tickets the board put in Verifying (CORE-277, CORE-300)
// (.github/workflows/board-verify.yml):
//   1. GET  /platform/work/items?status=verifying        (tickets whose code reached dev)
//   2. read what GitHub already knows about the dev commit (the same code is under test for
//      every ticket in the batch). It runs no test itself: a second, different test setup is
//      what marked 14 tickets by mistake (CORE-300 D2).
//        - "CI" on dev                          the full suite: lint, typecheck, tests, e2e
//        - "Post-deploy smoke test (dev)"       pwa-dev and the API really serve the commit
//        - the deploy workflows, when they ran  a failed or unfinished deploy
//      A check still running, cancelled or missing means "wait": nothing is reported and the
//      ticket stays in Verifying. A check that cannot be read is an error: nothing is reported either.
//   3. POST /platform/work/items/<KEY>/verify-result     { state, run_url, results }
//      run_url is the GitHub run that decided the result, so the board counts one red CI run once:
//      the first failed run keeps the ticket in Verifying, a second, different one marks it fail
//      and opens a fix ticket in Approved (D4).
// `results` is the AC -> test map: one row per line of the ticket's "Done when" section.
//
//   node infrastructure/scripts/board-verify.mjs [--sha <dev commit>] [--dry-run]
//   node infrastructure/scripts/board-verify.mjs --void <run url>     take back what a broken run reported (D1)
//
// env: BOARD_API_URL + BOARD_AGENT_TOKEN; GITHUB_REPOSITORY + GH_TOKEN (actions: read) for the checks.
// English only (CLAUDE.md).

import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseArgs } from "./board.mjs";
import { CHECKLIST, itemFacts } from "./done-gate.mjs";

const MAX_ROWS = 200;
const MAX_TEXT = 300;

/** Workflows that must have a green run on the dev commit. */
export const REQUIRED_WORKFLOWS = ["CI", "Post-deploy smoke test (dev)"];
/** Workflows that only run when their paths changed: checked when a run exists. */
export const OPTIONAL_WORKFLOWS = ["Deploy NeoSleepCare App", "Deploy API (Cloud Run)"];

const RED = ["failure", "timed_out"];
/** A superseded run says nothing about the commit. */
const IGNORED = ["cancelled", "skipped"];

/** "Done when" markdown → one acceptance criterion per bullet or non-empty line, markers stripped. */
export function acceptanceCriteria(doneWhen) {
  return String(doneWhen ?? "")
    .split("\n")
    .map((line) => line.replace(/^\s*(?:[-*+]|\d+[.)])\s*(?:\[[ xX]\]\s*)?/, "").trim())
    .filter(Boolean)
    .slice(0, MAX_ROWS)
    .map((text) => text.slice(0, MAX_TEXT));
}

/** One check's outcome as a per-test status: a check that did not finish was skipped, not failed. */
function testStatus(outcome) {
  if (outcome === "pass") return "pass";
  if (outcome === "fail") return "fail";
  return "skipped";
}

/** AC -> test rows for one ticket: one row per (criterion, check), each with its own status (CORE-329). */
export function resultRows(doneWhen, checks) {
  const criteria = acceptanceCriteria(doneWhen);
  const rows = criteria.length > 0 ? criteria : ["Ticket checks"];
  return rows
    .flatMap((ac) =>
      checks.map((c) => ({ ac, test: c.name.slice(0, MAX_TEXT), status: testStatus(c.outcome) })),
    )
    .slice(0, MAX_ROWS); // the API caps one result post at MAX_ROWS rows
}

/**
 * The overall state. A check that could not be read makes the whole run an "error": nothing is
 * known about the tickets, so nothing may be reported (CORE-300). A red check is a fail whatever
 * else is still running; otherwise an unfinished check means "wait"; pass only when all passed.
 */
export function overallState(checks) {
  if (checks.length === 0 || checks.some((c) => c.outcome === "error")) return "error";
  if (checks.some((c) => c.outcome === "fail")) return "fail";
  if (checks.some((c) => c.outcome === "wait")) return "wait";
  return "pass";
}

/** The run's page for its current attempt: a re-run of a red CI run is a new piece of evidence. */
function runPage(run) {
  return run.run_attempt > 1 ? `${run.html_url}/attempts/${run.run_attempt}` : run.html_url;
}

/**
 * One workflow's verdict on a commit, from GitHub's list of its runs:
 * a red run → fail; a run still going → wait; a green run → pass; no usable run → wait
 * (null for an optional workflow, which then is not a check at all).
 */
export function workflowCheck(name, runs, { optional = false } = {}) {
  const mine = runs.filter((r) => r.name === name && !IGNORED.includes(r.conclusion));
  const red = mine.find((r) => r.status === "completed" && RED.includes(r.conclusion));
  if (red) return { name, outcome: "fail", url: runPage(red) };
  const running = mine.find((r) => r.status !== "completed");
  if (running) return { name, outcome: "wait", url: runPage(running) };
  const green = mine.find((r) => r.conclusion === "success");
  if (green) return { name, outcome: "pass", url: runPage(green) };
  return optional ? null : { name, outcome: "wait" };
}

/** Every check for one dev commit. */
export function commitChecks(runs) {
  return [
    ...REQUIRED_WORKFLOWS.map((name) => workflowCheck(name, runs)),
    ...OPTIONAL_WORKFLOWS.map((name) => workflowCheck(name, runs, { optional: true })),
  ].filter(Boolean);
}

/** The run that decided the state: the red one for a fail, else the first check's (CI). */
export function evidenceUrl(checks, state) {
  const decided = state === "fail" ? checks.find((c) => c.outcome === "fail") : checks.find((c) => c.url);
  return decided?.url ?? null;
}

/** GitHub's workflow runs for one commit. Anything but a clean answer throws: that is an error, not a result. */
export async function commitRuns({ repo, sha, token, fetchImpl = fetch }) {
  const res = await fetchImpl(`https://api.github.com/repos/${repo}/actions/runs?head_sha=${sha}&per_page=100`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !Array.isArray(json?.workflow_runs)) throw new Error(`GitHub runs for ${sha} → ${res.status}`);
  return json.workflow_runs;
}

function api(config, fetchImpl) {
  const base = `${config.apiUrl.replace(/\/+$/, "")}/api/v1/platform/work`;
  const headers = { "X-Agent-Token": config.agentToken, "Content-Type": "application/json" };
  return async (path, init = {}) => {
    const res = await fetchImpl(`${base}${path}`, { ...init, headers });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`board ${init.method ?? "GET"} ${path} → ${res.status}: ${json.error ?? "request failed"}`);
    return json;
  };
}

/** Tickets waiting for verification. */
export async function pendingItems({ config, fetchImpl = fetch }) {
  let items;
  try {
    ({ items } = await api(config, fetchImpl)("/items?status=verifying"));
  } catch (err) {
    // The board API runs on prod; until the dev -> prod promotion it does not know the status yet.
    if (err instanceof Error && /→ 400: unknown status/.test(err.message)) {
      console.warn("board API does not know the verifying status yet (not promoted to prod): nothing to verify");
      return [];
    }
    throw err;
  }
  return items.filter((item) => item.verify_state === "pending");
}

/** Posts the result for one ticket. A 409 means the ticket left Verifying meanwhile: not an error. */
export async function postResult({ item, state, runUrl, checks, config, fetchImpl = fetch }) {
  const res = await fetchImpl(`${config.apiUrl.replace(/\/+$/, "")}/api/v1/platform/work/items/${item.key}/verify-result`, {
    method: "POST",
    headers: { "X-Agent-Token": config.agentToken, "Content-Type": "application/json" },
    body: JSON.stringify({ state, run_url: runUrl, results: resultRows(item.done_when, checks) }),
  });
  if (res.status === 409) return { skipped: true };
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`board POST ${item.key}/verify-result → ${res.status}: ${json.error ?? "request failed"}`);
  return json;
}

/** Takes back everything one run reported: marks, results and the fix tickets nobody touched (D1). */
export async function voidRun({ runUrl, config, fetchImpl = fetch }) {
  return api(config, fetchImpl)("/verify-runs/void", { method: "POST", body: JSON.stringify({ run_url: runUrl }) });
}

/**
 * Reads the checks for every pending ticket and reports each result. An errored or unfinished
 * run reports nothing: the tickets stay in Verifying and the next run picks them up again.
 */
export const READY_LABEL = "ready-to-close";

/** CORE-388: a green verify closes what a session vouched for (label), with the evidence the server demands. */
async function closeVerified({ keys, items, sha, config, fetchImpl, log }) {
  const call = api(config, fetchImpl);
  const checklist = Object.fromEntries(CHECKLIST.items.map((i) => [i.id, true]));
  for (const item of items.filter((i) => keys.includes(i.key) && (i.labels ?? []).includes(READY_LABEL) && !(i.labels ?? []).includes("hold"))) {
    try {
      // The server demands the ticket's own commit as ci_sha; the verified dev HEAD may be a later one.
      await call(`/items/${item.key}`, { method: "PATCH", body: JSON.stringify({ status: "done", evidence: { ci_sha: item.git_sha, checklist } }) });
      log(`${item.key}: closed by the agent`);
    } catch (err) {
      log(`${item.key}: not closed (${err.message}); the other tickets continue`);
    }
  }
}

export const NOT_CLOSED_MARK = "Not closed on merge";

/** CORE-454: what the board alone can vouch for. Review and the red-first test stay with the session. */
export function boardGaps(item) {
  // The verify result writes one row per check into ac_map (file = the workflow name): not a test.
  const checks = [...REQUIRED_WORKFLOWS, ...OPTIONAL_WORKFLOWS];
  const acMap = Array.isArray(item.ac_map) ? item.ac_map : [];
  const own = acMap
    .map((e) => ({ ...e, tests: (e.tests ?? []).filter((t) => !checks.includes(t.file ?? t.name)), verifyOnly: (e.tests ?? []).length > 0 }))
    .filter((e) => e.tests.length > 0 || !e.verifyOnly);
  const facts = itemFacts({ ...item, ac_map: own });
  const failed = [];
  if (!facts.storyAcs || !facts.acsTested) failed.push("story_acs");
  if (!facts.handover) failed.push("handover");
  return CHECKLIST.items.filter((i) => failed.includes(i.id)).map(({ id, text }) => `- ${id}: ${text}`);
}

/**
 * CORE-454: after a green verify, a card nobody marked is marked ready-to-close when the board
 * already holds its proof, so closeVerified closes it in the same run. A card with a gap gets one
 * comment that lists it. `hold` is deliberate and stays silent.
 */
async function markProven({ keys, items, config, fetchImpl, log }) {
  const call = api(config, fetchImpl);
  const ready = [];
  for (const listed of items.filter((i) => keys.includes(i.key) && !(i.labels ?? []).includes(READY_LABEL) && !(i.labels ?? []).includes("hold"))) {
    try {
      const { item, events = [] } = await call(`/items/${listed.key}`);
      // A person reopened it, or it went back for rework: the old pass says nothing about that.
      if (events.some((e) => e.from_status === "done" || (e.from_status === "needs_review" && e.to_status === "building"))) continue;
      const gaps = boardGaps(item);
      if (gaps.length === 0) {
        await call(`/items/${item.key}`, { method: "PATCH", body: JSON.stringify({ ready_to_close: true }) });
        ready.push({ ...item, labels: [...(item.labels ?? []), READY_LABEL] });
      } else if (!events.some((e) => String(e.body ?? "").startsWith(NOT_CLOSED_MARK))) {
        await call(`/items/${item.key}/comments`, { method: "POST", body: JSON.stringify({ body: `${NOT_CLOSED_MARK}: ${gaps.length} item(s) missing, so the card stays in Needs Review.\n${gaps.join("\n")}` }) });
        log(`${item.key}: not closed on merge, ${gaps.length} gap(s) commented`);
      }
    } catch (err) {
      log(`${listed.key}: merge close skipped (${err.message}); the other tickets continue`);
    }
  }
  return ready;
}

/** CORE-388: a red run on a commit takes back the closes the agent made on it. */
const REOPEN_WINDOW_MS = 2 * 3_600_000;
/** Done tickets the agent closed lately. A ticket's own commit is never the dev HEAD under test, so recency is the match. */
async function recentlyClosed({ config, fetchImpl, now = Date.now() }) {
  const { items } = await api(config, fetchImpl)("/items?status=done");
  return items.filter((i) => (i.labels ?? []).includes(READY_LABEL) && now - Date.parse(i.status_changed_at) <= REOPEN_WINDOW_MS);
}

async function reopenClosed({ sha, runUrl, config, fetchImpl, log }) {
  const call = api(config, fetchImpl);
  for (const item of await recentlyClosed({ config, fetchImpl })) {
    await call(`/items/${item.key}`, { method: "PATCH", body: JSON.stringify({ status: "needs_review" }) });
    await call(`/items/${item.key}/comments`, { method: "POST", body: JSON.stringify({ body: `Reopened: verification went red on ${sha.slice(0, 7)} (${runUrl}).` }) });
    log(`${item.key}: reopened, verification is red`);
  }
}

/** CORE-454: Needs Review cards that passed verification earlier and are still open. */
async function verifiedQueue({ config, fetchImpl }) {
  const { items = [] } = await api(config, fetchImpl)("/items?status=needs_review");
  return items.filter((i) => i.verify_state === "pass" && !(i.labels ?? []).includes("hold"));
}

/** Marks what the board can vouch for, then closes everything marked ready-to-close. */
async function closeProven({ keys, items, sha, config, fetchImpl, log }) {
  const proven = await markProven({ keys, items, config, fetchImpl, log });
  const byKey = new Map(items.map((i) => [i.key, i]));
  for (const p of proven) byKey.set(p.key, p); // the fresh copy carries the new label and the ticket's own commit
  await closeVerified({ keys, items: [...byKey.values()], sha, config, fetchImpl, log });
}

export async function verifyPending({ config, sha, runChecks, fetchImpl = fetch, log = console.log }) {
  const items = await pendingItems({ config, fetchImpl });
  log(`${items.length} ticket(s) waiting for verification: ${items.map((i) => i.key).join(", ") || "none"}`);
  const queue = await verifiedQueue({ config, fetchImpl });
  if (items.length === 0 && queue.length === 0 && (await recentlyClosed({ config, fetchImpl })).length === 0) return { state: null, reported: [] };

  let checks;
  try {
    checks = await runChecks();
  } catch (err) {
    log(`checks could not be read: ${err.message}`);
    return { state: "error", reported: [] };
  }
  const state = overallState(checks);
  log(`checks: ${checks.map((c) => `${c.name} ${c.outcome}`).join("; ") || "none"} → ${state}`);
  const runUrl = evidenceUrl(checks, state);
  if (state === "error" || state === "wait") return { state, reported: [] };
  if (!runUrl) return { state: "error", reported: [] };
  if (items.length === 0) {
    // Nothing waiting, but a red run still takes back what the agent closed lately.
    if (state === "pass") await closeProven({ keys: queue.map((i) => i.key), items: queue, sha, config, fetchImpl, log });
    else if (sha) await reopenClosed({ sha, runUrl, config, fetchImpl, log });
    return { state: state === "fail" ? state : null, reported: [] };
  }

  const reported = [];
  for (const item of items) {
    const out = await postResult({ item, state, runUrl, checks, config, fetchImpl });
    log(out.skipped ? `${item.key}: left Verifying meanwhile, skipped` : `${item.key}: ${state} (${runUrl})`);
    if (!out.skipped) reported.push(item.key);
  }
  if (state === "pass") {
    const all = [...items, ...queue.filter((q) => !items.some((i) => i.key === q.key))];
    await closeProven({ keys: [...reported, ...all.slice(items.length).map((i) => i.key)], items: all, sha, config, fetchImpl, log });
  }
  if (state === "fail" && sha) await reopenClosed({ sha, runUrl, config, fetchImpl, log });
  return { state, reported };
}

async function main() {
  const { flags } = parseArgs(process.argv.slice(2));
  const { BOARD_API_URL, BOARD_AGENT_TOKEN, GITHUB_REPOSITORY, GH_TOKEN } = process.env;
  if (!BOARD_API_URL || !BOARD_AGENT_TOKEN) throw new Error("BOARD_API_URL and BOARD_AGENT_TOKEN are required");
  const config = { apiUrl: BOARD_API_URL, agentToken: BOARD_AGENT_TOKEN };

  if (flags.void !== undefined) {
    if (typeof flags.void !== "string") throw new Error("--void <run url> is required");
    const out = await voidRun({ runUrl: flags.void, config });
    console.log(`voided ${flags.void}: marks cleared on ${out.voided.join(", ") || "none"}; fix tickets canceled: ${out.canceled.join(", ") || "none"}; kept (already in work): ${out.kept.join(", ") || "none"}`);
    return;
  }

  if (!GITHUB_REPOSITORY || !GH_TOKEN) throw new Error("GITHUB_REPOSITORY and GH_TOKEN are required to read the checks");
  const sha = typeof flags.sha === "string" ? flags.sha : execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf-8" }).trim();
  const runChecks = async () => commitChecks(await commitRuns({ repo: GITHUB_REPOSITORY, sha, token: GH_TOKEN }));
  console.log(`dev commit under test: ${sha}`);

  if (flags["dry-run"]) {
    const items = await pendingItems({ config });
    const checks = await runChecks();
    console.log(`dry run: ${items.map((i) => i.key).join(", ") || "none"} → ${checks.map((c) => `${c.name} ${c.outcome}`).join("; ")} → ${overallState(checks)}`);
    return;
  }
  const { state } = await verifyPending({ config, sha, runChecks });
  if (state === "error") throw new Error("the checks could not be read; no ticket was marked. Fix the cause and re-run this workflow");
  if (state === "wait") console.log("a check has not finished; no ticket was marked. This workflow runs again when CI or the smoke test completes");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => {
    console.error(`board-verify: ${err.message}`);
    process.exit(1);
  });
}
