#!/usr/bin/env node
// ci-red-ticket — when CI on dev goes red twice in a row with the same failing step and
// tests, file one urgent ticket on the board (CORE-731). Runs in GitHub Actions from
// .github/workflows/ci-red-ticket.yml. The ticket lands in Approved, labelled `ci-red`:
// the API forces that for the agent token, approving it stays human.
//
// env: GITHUB_REPOSITORY, RUN_ID, GH_TOKEN (gh CLI), BOARD_API_URL + BOARD_AGENT_TOKEN.
// English only (CLAUDE.md).

import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseFailures } from "./ci-status.mjs";

const ANSI = /\x1b\[[0-9;]*m/g;
const LOG_PREFIX = /^[^\t]*\t[^\t]*\t\d{4}-\d{2}-\d{2}T[\d:.]+Z ?/;
const CLOSED = new Set(["done", "canceled", "cancelled"]);

/** Failing test names from a failed-step log: node:test top-level `not ok N - name`, plus Playwright/Vitest lines. */
export function failureLines(log) {
  const out = new Set(parseFailures(log));
  for (const raw of log.split("\n")) {
    const line = raw.replace(ANSI, "").replace(LOG_PREFIX, "");
    const m = /^not ok \d+ - (.+?)\s*$/.exec(line);
    if (m) out.add(m[1]);
  }
  return [...out];
}

/** Stable id of one failure: the failed step(s) plus the failing tests, order and numbering ignored. */
export function failureSignature(steps, lines) {
  const key = [...new Set(steps)].sort().join("|") + "\n" + [...new Set(lines)].sort().join("\n");
  return `ci-red:${createHash("sha1").update(key).digest("hex").slice(0, 10)}`;
}

/** File only when the same failure is red on this run and on the run before it. */
export function shouldFile({ current, previous }) {
  return Boolean(current) && current === previous;
}

/** The open ticket that already carries this signature in its title, or null. */
export function openTicketFor(items, sig) {
  return items.find((item) => !CLOSED.has(item.status) && item.title.includes(sig)) ?? null;
}

export function ticketPayload({ steps, lines, sig, runUrl }) {
  const step = steps[0] ?? "CI";
  const shown = lines.slice(0, 5);
  return {
    team: "CORE",
    title: `CI red on dev: ${step.slice(0, 70)} [${sig}]`,
    problem: `CI on dev fails the same way on two runs in a row.\nStep: ${steps.join(", ") || "unknown"}\n${shown.length ? `Failing:\n- ${shown.join("\n- ")}\n` : ""}Run: ${runUrl}`,
    change: "Find why it fails and fix it; a dependency advisory needs the package bumped. Not a flake: it repeated.",
    done_when: "CI on dev is green again for this step.",
  };
}

/** Looks for an open ticket with the signature, files one when there is none. */
export async function fileTicket({ payload, sig, config, fetchImpl = fetch }) {
  const base = `${config.apiUrl.replace(/\/+$/, "")}/api/v1/platform/work`;
  const call = async (method, path, body) => {
    const res = await fetchImpl(`${base}${path}`, {
      method,
      headers: { "X-Agent-Token": config.agentToken, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`board ${method} ${path} → ${res.status}: ${json.error ?? "request failed"}`);
    return json;
  };
  const { items = [] } = await call("GET", `/items?team=CORE&label=ci-red&q=${encodeURIComponent(sig)}`);
  const open = openTicketFor(items, sig);
  if (open) return `${open.key} already open`;
  const { item } = await call("POST", "/items", payload);
  return `filed ${item.key}`;
}

function gh(args) {
  return execFileSync("gh", args, { encoding: "utf-8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
}

/** The failure of one CI run: its failed steps and failing tests, or null when it did not fail. */
function describeRun(repo, runId) {
  const { jobs } = JSON.parse(gh(["api", `repos/${repo}/actions/runs/${runId}/jobs?per_page=100`]));
  const failed = jobs.filter((job) => job.conclusion === "failure");
  if (!failed.length) return null;
  const steps = failed.flatMap((job) => job.steps.filter((s) => s.conclusion === "failure").map((s) => s.name));
  let log = "";
  try {
    log = gh(["run", "view", String(runId), "--repo", repo, "--log-failed"]);
  } catch {
    // no log (expired or still being written): the step names alone make the signature
  }
  const lines = failureLines(log);
  return { steps, lines, sig: failureSignature(steps, lines) };
}

async function main() {
  const repo = process.env.GITHUB_REPOSITORY;
  const runId = process.env.RUN_ID;
  if (!repo || !runId) throw new Error("GITHUB_REPOSITORY and RUN_ID are required");
  const current = describeRun(repo, runId);
  if (!current) return console.log("this run did not fail: nothing to do");
  const { workflow_runs: runs } = JSON.parse(gh(["api", `repos/${repo}/actions/workflows/ci.yml/runs?branch=dev&status=completed&per_page=20`]));
  const here = runs.find((run) => String(run.id) === String(runId));
  const before = runs.filter((run) => run.event !== "pull_request" && !["cancelled", "skipped", "neutral"].includes(run.conclusion) && Date.parse(run.created_at) < Date.parse(here?.created_at ?? new Date().toISOString()));
  const previous = before[0]?.conclusion === "failure" ? describeRun(repo, before[0].id) : null;
  console.log(`signature ${current.sig}; previous ${previous?.sig ?? "none (green or no run)"}`);
  if (!shouldFile({ current: current.sig, previous: previous?.sig ?? null })) return console.log("not filed: the same failure has not repeated yet");
  const { BOARD_API_URL, BOARD_AGENT_TOKEN } = process.env;
  if (!BOARD_API_URL || !BOARD_AGENT_TOKEN) return console.log("::warning::BOARD_API_URL / BOARD_AGENT_TOKEN missing: ticket not filed");
  const runUrl = `https://github.com/${repo}/actions/runs/${runId}`;
  console.log(await fileTicket({ payload: ticketPayload({ ...current, runUrl }), sig: current.sig, config: { apiUrl: BOARD_API_URL, agentToken: BOARD_AGENT_TOKEN } }));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((err) => { console.error(err.message); process.exit(1); });
