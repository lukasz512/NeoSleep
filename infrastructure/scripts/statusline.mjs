#!/usr/bin/env node
// statusline — the Claude Code status line (CORE-695): context %, session cost, ticket,
// branch/worktree, session time, model, CI state and changed lines. Claude Code pipes the
// session JSON to stdin and prints our one line. CI is refreshed at most once a minute and
// shows "CI ?" when GitHub cannot be reached, so the other metrics never wait on it.
//   settings: "statusLine": {"type": "command", "command": "node infrastructure/scripts/statusline.mjs"}
// English only (CLAUDE.md). No dependencies beyond Node.

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function formatDuration(ms) {
  const m = Math.floor((num(ms) ?? 0) / 60000);
  return m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}` : `${m}m`;
}

export const ciLabel = (state) =>
  ({ success: "CI ✓", failure: "CI ✗", pending: "CI …", none: "CI –" })[state] ?? "CI ?";

/** `session` is Claude Code's status JSON, `extra` = {branch, ticket, ci}. Missing parts are left out, never invented. */
export function statusLine(session, { branch = "", ticket = "", ci } = {}) {
  const used = num(session?.context_window?.used_percentage);
  const cost = num(session?.cost?.total_cost_usd);
  const added = num(session?.cost?.total_lines_added);
  const removed = num(session?.cost?.total_lines_removed);
  const parts = [
    used === null ? null : `ctx ${Math.round(used)}%`,
    cost === null ? null : `$${cost.toFixed(2)}`,
    ticket || null,
    branch || null,
    num(session?.cost?.total_duration_ms) === null ? null : formatDuration(session.cost.total_duration_ms),
    session?.model?.display_name ?? null,
    ciLabel(ci),
    added === null && removed === null ? null : `+${added ?? 0}/-${removed ?? 0}`,
  ];
  return parts.filter(Boolean).join(" · ");
}

const git = (cwd, ...args) => {
  try {
    return execFileSync("git", args, { cwd, encoding: "utf-8", stdio: ["ignore", "pipe", "ignore"], timeout: 1500 }).trim();
  } catch {
    return "";
  }
};

function cachedCi(cwd, branch) {
  const file = join(tmpdir(), `neo-statusline-ci-${branch.replace(/\W/g, "_")}.json`);
  try {
    if (Date.now() - statSync(file).mtimeMs < 60_000) return JSON.parse(readFileSync(file, "utf-8")).state;
  } catch {
    /* stale or missing: refresh below */
  }
  let state = "unknown";
  try {
    const script = fileURLToPath(new URL("./ci-status.mjs", import.meta.url));
    const out = execFileSync("node", [script, "--branch", branch], { cwd, encoding: "utf-8", stdio: ["ignore", "pipe", "ignore"], timeout: 4000 });
    state = JSON.parse(out).state;
  } catch {
    /* GitHub unreachable: CI stays unknown */
  }
  try {
    writeFileSync(file, JSON.stringify({ state }));
  } catch {
    /* read-only tmp is fine */
  }
  return state;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let session = {};
  try {
    session = JSON.parse(readFileSync(0, "utf-8"));
  } catch {
    /* no stdin: print what we can */
  }
  const cwd = session?.workspace?.current_dir ?? process.cwd();
  const branch = git(cwd, "rev-parse", "--abbrev-ref", "HEAD");
  const ticket = (branch.match(/(?:^|[-/])((?:core|neo)-\d+)/i) ?? [])[1]?.toUpperCase() ?? "";
  console.log(statusLine(session, { branch, ticket, ci: branch ? cachedCi(cwd, branch) : undefined }));
}
