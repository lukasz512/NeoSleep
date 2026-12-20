#!/usr/bin/env node
// CORE-674: `pnpm worktree:ready` makes a fresh worktree usable in one step:
// dependencies, the shared test database, and the board token from the main checkout.
// Every step is idempotent; a failing step is named and the run goes on.
import { spawnSync, execFileSync } from "node:child_process";
import { existsSync, copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Decide the steps from what already exists. Pure, so the test needs no git or pnpm. */
export function readyPlan({ hasModules, hasBoard, mainBoard }) {
  const steps = [];
  steps.push(hasModules ? { label: "dependencies", skip: "already installed" } : { label: "dependencies", cmd: "pnpm", args: ["install", "--frozen-lockfile", "--prefer-offline"] });
  steps.push({ label: "test database", cmd: "pnpm", args: ["test-db", "up", "--migrate"] });
  if (hasBoard) steps.push({ label: "board token", skip: "already present" });
  else if (mainBoard) steps.push({ label: "board token", copyFrom: mainBoard });
  else steps.push({ label: "board token", warn: "none in the main checkout; run the board login there" });
  return steps;
}

function mainCheckout() {
  const common = execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: ROOT, encoding: "utf8" }).trim();
  return dirname(common);
}

function main() {
  const board = join(ROOT, ".claude/local/board.json");
  const mainBoardPath = join(mainCheckout(), ".claude/local/board.json");
  const plan = readyPlan({
    hasModules: existsSync(join(ROOT, "node_modules/.bin/tsc")),
    hasBoard: existsSync(board),
    mainBoard: existsSync(mainBoardPath) ? mainBoardPath : null,
  });
  let failed = 0;
  for (const s of plan) {
    if (s.skip) console.log(`ok   ${s.label} (${s.skip})`);
    else if (s.warn) console.log(`warn ${s.label}: ${s.warn}`);
    else if (s.copyFrom) {
      mkdirSync(dirname(board), { recursive: true });
      copyFileSync(s.copyFrom, board);
      console.log(`ok   ${s.label} (copied)`);
    } else {
      const r = spawnSync(s.cmd, s.args, { cwd: ROOT, encoding: "utf8" });
      if (r.status === 0) console.log(`ok   ${s.label}`);
      else {
        failed++;
        console.log(`FAIL ${s.label}\n${r.stdout}${r.stderr}`);
      }
    }
  }
  if (failed) process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
