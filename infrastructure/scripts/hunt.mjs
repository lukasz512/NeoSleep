#!/usr/bin/env node
// hunt — start the e2e flake hunt for a ready branch (CORE-450).
//
//   pnpm hunt [branch]   → hunts the specs the branch changed vs dev, on GitHub Actions
//
// The session runs this at handover; the `ready` label on the PR does the same later.
// Defaults to the current branch. The branch must be pushed. English only (CLAUDE.md).

import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const BRANCH_RE = /^[\w./-]+$/;

/** gh arguments that start a ready run on `branch`. */
export function huntArgs(branch) {
  if (!BRANCH_RE.test(branch)) throw new Error(`branch: not a plain branch name: ${branch}`);
  if (branch === "dev" || branch === "prod") throw new Error("branch: hunt a work branch, not dev or prod (the nightly run covers those)");
  return ["workflow", "run", "e2e-flake-hunt.yml", "--ref", branch, "-f", "ready=true"];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const branch = process.argv[2] ?? execFileSync("git", ["branch", "--show-current"], { encoding: "utf-8" }).trim();
  execFileSync("gh", huntArgs(branch), { stdio: "inherit" });
  console.log(`Flake hunt started for ${branch}. Result: gh run list --workflow e2e-flake-hunt.yml --branch ${branch}`);
}
