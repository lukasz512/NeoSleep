#!/usr/bin/env node
// board-sweep — returns abandoned Needs Review cards (CORE-454, .github/workflows/board-sweep.yml):
//   - idle 14 days: one comment that says why and when the card returns to Backlog;
//   - 7 days after that comment, with no activity since: back to Backlog, reason commented.
// Idle time ignores the sweep's own comment. A card with `hold` or `ready-to-close`, or with an
// open pull request, is never touched. Any comment or move after the warning restarts the count.
//
//   node infrastructure/scripts/board-sweep.mjs [--dry-run]
//
// env: BOARD_API_URL + BOARD_AGENT_TOKEN; GITHUB_REPOSITORY + GH_TOKEN (pull-requests: read).
// English only (CLAUDE.md).

import { fileURLToPath } from "node:url";
import { parseArgs } from "./board.mjs";

export const IDLE_WARN_DAYS = 14;
export const IDLE_RETURN_DAYS = 7;
export const WARN_MARK = "Idle in Needs Review:";
const DAY = 86_400_000;
const SKIP_LABELS = ["hold", "ready-to-close"];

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

const isWarning = (event) => String(event.body ?? "").startsWith(WARN_MARK);
const time = (value) => Date.parse(value) || 0;

/** What the sweep does with one card: "warn", "return" or null. */
export function decide(item, events, now) {
  const labels = (item.labels ?? []).map((l) => l.toLowerCase());
  if (labels.some((l) => SKIP_LABELS.includes(l))) return null;
  if (["dev", "prod"].includes(item.git_state)) return null; // merged work is not abandoned
  const warnings = events.filter(isWarning);
  const lastWarning = Math.max(0, ...warnings.map((e) => time(e.created_at)));
  const lastActivity = Math.max(time(item.status_changed_at), ...events.filter((e) => !isWarning(e)).map((e) => time(e.created_at)));
  if (now - lastActivity < IDLE_WARN_DAYS * DAY) return null;
  if (lastWarning <= lastActivity) return "warn"; // never warned since the last activity
  return now - lastWarning >= IDLE_RETURN_DAYS * DAY ? "return" : null;
}

/** Sweeps Needs Review. `hasOpenPr(item)` tells whether the card's branch has an open pull request. */
export async function sweep({ config, fetchImpl = fetch, now = Date.now(), hasOpenPr, log = console.log, dryRun = false }) {
  const call = api(config, fetchImpl);
  const { items } = await call("/items?status=needs_review");
  const done = { warned: [], returned: [] };
  for (const listed of items) {
    try {
      const { item, events = [] } = await call(`/items/${listed.key}`);
      const action = decide(item, events, now);
      if (!action || (await hasOpenPr(item))) continue;
      if (dryRun) {
        log(`${item.key}: would ${action}`);
        continue;
      }
      const total = IDLE_WARN_DAYS + IDLE_RETURN_DAYS;
      const body =
        action === "warn"
          ? `${WARN_MARK} no activity for ${IDLE_WARN_DAYS} days. With no comment or move in the next ${IDLE_RETURN_DAYS} days this card returns to Backlog. Comment here to keep it in Needs Review.`
          : `Returned to Backlog by the sweep: no activity for ${total} days in Needs Review and no open pull request. Nothing was lost; pick it up again from Backlog.`;
      // Move first: a refused move must not leave a comment saying the card moved.
      if (action === "return") await call(`/items/${item.key}`, { method: "PATCH", body: JSON.stringify({ status: "backlog" }) });
      await call(`/items/${item.key}/comments`, { method: "POST", body: JSON.stringify({ body }) });
      (action === "warn" ? done.warned : done.returned).push(item.key);
      log(`${item.key}: ${action === "warn" ? "warned" : "returned to Backlog"}`);
    } catch (err) {
      log(`${listed.key}: sweep skipped (${err.message}); the other cards continue`);
    }
  }
  return done;
}

/** GitHub: does the card's branch have an open pull request? A card with no branch has none. */
export function openPrChecker({ repo, token, fetchImpl = fetch }) {
  return async (item) => {
    if (!item.branch) return false;
    const owner = repo.split("/")[0];
    const url = `https://api.github.com/repos/${repo}/pulls?state=open&head=${encodeURIComponent(`${owner}:${item.branch}`)}`;
    const res = await fetchImpl(url, { headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" } });
    if (!res.ok) throw new Error(`GitHub pulls → ${res.status}`); // unknown is not "no PR": the card is skipped
    return (await res.json()).length > 0;
  };
}

async function main() {
  const { flags } = parseArgs(process.argv.slice(2));
  const { BOARD_API_URL, BOARD_AGENT_TOKEN, GITHUB_REPOSITORY, GH_TOKEN } = process.env;
  if (!BOARD_API_URL || !BOARD_AGENT_TOKEN) throw new Error("BOARD_API_URL and BOARD_AGENT_TOKEN are required");
  if (!GITHUB_REPOSITORY || !GH_TOKEN) throw new Error("GITHUB_REPOSITORY and GH_TOKEN are required to look for open pull requests");
  const config = { apiUrl: BOARD_API_URL, agentToken: BOARD_AGENT_TOKEN };
  const done = await sweep({ config, hasOpenPr: openPrChecker({ repo: GITHUB_REPOSITORY, token: GH_TOKEN }), dryRun: Boolean(flags["dry-run"]) });
  console.log(`warned: ${done.warned.join(", ") || "none"}; returned to Backlog: ${done.returned.join(", ") || "none"}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => {
    console.error(`board-sweep: ${err.message}`);
    process.exit(1);
  });
}
