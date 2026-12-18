#!/usr/bin/env node
// review-evidence — records "the review ran and no open alert sits on a file this branch touched" (CORE-530).
//
//   node infrastructure/scripts/review-evidence.mjs <TICKET>
//     → run it AFTER /code-review and after its findings are fixed. It reads the open code-scanning
//       alerts from GitHub, counts those on files the branch changed, and writes `reviewed`,
//       `openAlerts` and `reviewedSha` into .claude/local/artifacts/<TICKET>.json. Exit 1 while
//       any alert on a touched file is open.
//
// Before this, nothing wrote `reviewed`, so the Done gate could never pass. English only (CLAUDE.md).

import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gateGitFacts } from "./done-gate.mjs";

/** Open alerts whose file the branch changed (alerts elsewhere in the repo are not this change's). */
export function touchedAlertCount(alerts, changedFiles) {
  const touched = new Set(changedFiles);
  return alerts.filter((a) => touched.has(a?.most_recent_instance?.location?.path)).length;
}

export function reviewEvidence(alerts, changedFiles, sha) {
  return { reviewed: true, openAlerts: touchedAlertCount(alerts, changedFiles), reviewedSha: sha };
}

function main() {
  const ticket = process.argv[2];
  if (!ticket) throw new Error("usage: review-evidence.mjs <TICKET>");
  const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf-8" }).trim();
  const sha = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf-8" }).trim();
  const raw = execFileSync("gh", ["api", "repos/{owner}/{repo}/code-scanning/alerts?state=open&per_page=100", "--paginate"], { encoding: "utf-8" });
  const alerts = JSON.parse(raw.replace(/\]\s*\[/g, ","));
  const evidence = reviewEvidence(alerts, gateGitFacts(ticket).changedFiles, sha);
  const file = join(root, ".claude/local/artifacts", `${ticket}.json`);
  mkdirSync(dirname(file), { recursive: true });
  let marker = {};
  try {
    marker = JSON.parse(readFileSync(file, "utf-8"));
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
  }
  writeFileSync(file, JSON.stringify({ ...marker, ...evidence }, null, 2));
  console.log(`${ticket}: reviewed, ${evidence.openAlerts} open alert(s) on files this branch touched`);
  process.exit(evidence.openAlerts === 0 ? 0 : 1);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
