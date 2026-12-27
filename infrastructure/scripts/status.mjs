#!/usr/bin/env node
// CORE-722 (A18): one screen with the state of the current branch.  pnpm status
// Read-only: branch, ticket, ahead/behind dev, dirty tree, CI of HEAD, PR, Artifact marker, next step.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Ticket key such as CORE-722 from a branch name, or null. */
export function ticketOf(branch) {
  const m = /(?:^|[-/])([a-z]+)-(\d+)(?:-|$)/i.exec(branch);
  return m ? `${m[1].toUpperCase()}-${m[2]}` : null;
}

/** The next thing to do, from the facts. Pure. */
export function nextStep(s) {
  if (["dev", "prod"].includes(s.branch)) return "you are on a shared branch: start a worktree";
  if (s.dirty) return "commit your changes";
  if (!s.pushed || s.unpushed > 0) return "git push";
  if (s.ci === "none" || s.ci === "in_progress") return "wait for CI (one ci-wait per push)";
  if (s.ci !== "success") return "fix CI (max 2 attempts), then push";
  if (!s.markerIndexed) return "publish the Artifact (/ship-artifact) and index it";
  if (!s.pr) return "pnpm pr:open";
  return "Łukasz merges the PR";
}

/** Render the screen. Pure. */
export function format(s) {
  const rows = [
    ["branch", s.branch],
    ["ticket", s.ticket ?? "none in the branch name"],
    ["vs dev", `${s.ahead} ahead, ${s.behind} behind${s.pushed ? "" : " (not pushed)"}`],
    ["tree", s.dirty ? "uncommitted changes" : "clean"],
    ["CI", s.ci],
    ["PR", s.pr ?? "none"],
    ["artifact", s.markerIndexed ? "indexed" : s.marker ? "marker without index row" : "no marker"],
    ["next", nextStep(s)],
  ];
  return rows.map(([k, v]) => `${k.padEnd(9)}${v}`).join("\n");
}

const run = (cmd, args) => {
  try {
    return execFileSync(cmd, args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
};

function collect() {
  const branch = run("git", ["rev-parse", "--abbrev-ref", "HEAD"]);
  const sha = run("git", ["rev-parse", "HEAD"]);
  const ticket = ticketOf(branch);
  const [behind, ahead] = (run("git", ["rev-list", "--left-right", "--count", "origin/dev...HEAD"]) || "0 0").split(/\s+/).map(Number);
  const remote = run("git", ["rev-parse", `origin/${branch}`]);
  const unpushed = remote ? Number(run("git", ["rev-list", "--count", `origin/${branch}..HEAD`]) || 0) : 0;
  const ciJson = run("gh", ["run", "list", "--workflow", "ci.yml", "--branch", branch, "--commit", sha, "--json", "status,conclusion", "--limit", "1"]);
  let ci = "none";
  if (ciJson) {
    const r = JSON.parse(ciJson)[0];
    if (r) ci = r.status === "completed" ? r.conclusion : r.status;
  }
  const prJson = run("gh", ["pr", "list", "--head", branch, "--state", "open", "--json", "url"]);
  const pr = prJson ? (JSON.parse(prJson)[0]?.url ?? null) : null;
  const markerFile = ticket ? join(ROOT, ".claude", "local", "artifacts", `${ticket}.json`) : "";
  const marker = markerFile && existsSync(markerFile) ? JSON.parse(readFileSync(markerFile, "utf8")) : null;
  return {
    branch,
    ticket,
    ahead: ahead || 0,
    behind: behind || 0,
    pushed: Boolean(remote),
    unpushed,
    dirty: Boolean(run("git", ["status", "--porcelain"])),
    ci,
    pr,
    marker: Boolean(marker),
    markerIndexed: Boolean(marker?.indexed),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(format(collect()));
