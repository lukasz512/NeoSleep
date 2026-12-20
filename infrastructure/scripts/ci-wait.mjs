#!/usr/bin/env node
// ci-wait — wait for a branch HEAD's CI to finish without draining the GitHub API
// (CORE-128). `gh run watch` polls every 3 s (~40 calls a minute per session) and a few
// sessions doing that at once exhausted the 5000/h limit. This asks ci-status.mjs at
// most once a minute; ci-status shares its answer with every other session through
// the gh-cache, so N sessions waiting on CI cost about one call a minute in total.
// Run it in the background:
//
//   node infrastructure/scripts/ci-wait.mjs [--branch <b>] [--sha <sha>] [--max-minutes 45]
//     → prints the final ci-status JSON; exit 0 green, 1 red, 2 gave up (still pending),
//       3 another ci-wait already waits on this commit
//
// One wait per commit (CORE-247): it holds .claude/local/ci-wait/<sha>.pid while it runs.
// The quality gate reads that file and lets the turn end instead of blocking again, and
// a second ci-wait for the same commit exits at once.
//
// English only (CLAUDE.md). No dependencies beyond Node.

import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ciStatus } from "./ci-status.mjs";
import { runAutopilot, devFailuresFromGh, loadQuarantine } from "./ci-autopilot.mjs";

export const POLL_MS = 60_000;

export const lockFile = (dir, sha) => join(dir, `${sha}.pid`);

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    // EPERM: the process exists but belongs to someone else.
    return err.code === "EPERM";
  }
}

function holder(file) {
  try {
    const pid = Number(readFileSync(file, "utf-8").trim());
    return Number.isInteger(pid) && pid > 0 ? pid : null;
  } catch {
    // benign: no lock file
    return null;
  }
}

/** Takes the lock unless a live process holds it. A stale or unreadable file is overwritten. */
export function acquireLock(file, { pid = process.pid, alive = isAlive } = {}) {
  const current = holder(file);
  if (current && current !== pid && alive(current)) return { ok: false, pid: current };
  writeFileSync(file, `${pid}\n`);
  return { ok: true };
}

/** Removes the lock only when this process still holds it. */
export function releaseLock(file, pid = process.pid) {
  if (holder(file) === pid) rmSync(file, { force: true });
}

/** CORE-497: a green CI is written into the ship marker by the tool, not typed by the session. */
export function recordCi(markerFile, status, sha) {
  if (status.state !== "success") return;
  let marker = {};
  try {
    marker = JSON.parse(readFileSync(markerFile, "utf-8"));
  } catch {
    // benign: no marker yet
  }
  writeFileSync(markerFile, JSON.stringify({ ...marker, testsGreen: true, ciGreen: true, ciSha: sha }, null, 2));
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Polls `check()` until the state is final. `wait` and `clock` are injectable for tests.
 * A rate-limit answer waits until GitHub's cooldown ends instead of retrying sooner.
 */
export const MAX_CONSECUTIVE_ERRORS = 5;

export async function waitForCi({ check, maxMs = 45 * 60_000, pollMs = POLL_MS, wait = sleep, clock = Date.now }) {
  const start = clock();
  let errors = 0;
  for (;;) {
    let status;
    try {
      status = check();
      errors = 0;
    } catch (err) {
      // CORE-497: a GitHub network error is not a red CI; retry, and give up as "error" (exit 2), never "failure".
      errors += 1;
      status = { state: "error", error: err instanceof Error ? err.message : String(err) };
      if (errors >= MAX_CONSECUTIVE_ERRORS) return status;
    }
    if (status.state === "success" || status.state === "failure") return status;
    const elapsed = clock() - start;
    if (elapsed >= maxMs) return status;
    const untilMs = status.state === "rate_limited" && status.until ? Date.parse(status.until) - clock() : 0;
    await wait(Math.min(Math.max(pollMs, untilMs), maxMs - elapsed));
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (name) => {
    const i = process.argv.indexOf(`--${name}`);
    return i > 0 ? process.argv[i + 1] : undefined;
  };
  const branch = arg("branch");
  const sha = arg("sha");
  const maxMs = Number(arg("max-minutes") ?? 45) * 60_000;
  const git = (...args) => execFileSync("git", args, { encoding: "utf-8" }).trim();
  const dir = join(git("rev-parse", "--show-toplevel"), ".claude/local/ci-wait");
  mkdirSync(dir, { recursive: true });
  const file = lockFile(dir, git("rev-parse", sha ?? "HEAD"));
  const lock = acquireLock(file);
  if (!lock.ok) {
    process.stdout.write(`already waiting on this commit (pid ${lock.pid}); you are re-invoked when it exits. Don't start another one.\n`);
    process.exit(3);
  }
  process.on("exit", () => releaseLock(file));
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(130));
  const status = await waitForCi({ check: () => ciStatus({ branch, sha }), maxMs });
  const ticket = /(?:^|[-/])(core|neo)-(\d+)/i.exec(branch ?? git("rev-parse", "--abbrev-ref", "HEAD"));
  let final = status;
  if (ticket) {
    const root = git("rev-parse", "--show-toplevel");
    const artifacts = join(root, ".claude/local/artifacts");
    mkdirSync(artifacts, { recursive: true });
    const key = `${ticket[1].toUpperCase()}-${ticket[2]}`;
    const markerFile = join(artifacts, `${key}.json`);
    // CORE-684: a red run is classified and acted on here (one rerun for a flake), not left for a human to notice.
    for (let round = 0; final.state === "failure" && round < 2; round++) {
      const entry = runAutopilot({
        status: final,
        branchFiles: git("diff", "--name-only", "origin/dev...HEAD").split("\n").filter(Boolean),
        devFailures: () => devFailuresFromGh(),
        quarantine: loadQuarantine(),
        markerFile,
        gh: (args) => execFileSync("gh", args, { encoding: "utf-8", maxBuffer: 64 * 1024 * 1024 }),
        comment: (text) => execFileSync("pnpm", ["board", "comment", key, text], { cwd: root, stdio: "ignore" }),
        move: (to) => execFileSync("pnpm", ["board", "move", key, to], { cwd: root, stdio: "ignore" }),
      });
      if (entry.action !== "rerun") break;
      // The rerun is a new attempt of the same commit: read it fresh, the shared cache still holds the red one.
      final = await waitForCi({ check: () => ciStatus({ branch, sha, cachePath: null }), maxMs });
    }
    recordCi(markerFile, final, git("rev-parse", sha ?? "HEAD"));
  }
  process.stdout.write(JSON.stringify(final) + "\n");
  process.exit(final.state === "success" ? 0 : final.state === "failure" ? 1 : 2);
}
