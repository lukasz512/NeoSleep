#!/usr/bin/env node
// CORE-668: `pnpm gate` — lint + typecheck + test for what changed against dev, nothing else.
// Scope is computed by affected-workspaces.sh, the same helper the pre-push hook and the quality gate use.
// Prints only failing output; a green step is one line.
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Plan the steps for a list of changed paths. Pure, so the test needs no git. */
export function planGate(changed, affectedDirs) {
  const steps = [];
  for (const dir of affectedDirs) {
    for (const script of ["lint", "typecheck", "test"]) {
      steps.push({ label: `${dir} ${script}`, cmd: "pnpm", args: ["--filter", `./${dir}`, script] });
    }
  }
  const tooling = changed.some((p) => p.startsWith(".claude/") || p.startsWith("infrastructure/") || p.startsWith(".husky/"));
  if (tooling) steps.push({ label: "tooling tests", cmd: "pnpm", args: ["tooling:test"] });
  return steps;
}

function git(args) {
  return execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();
}

function changedFiles(base) {
  const mergeBase = git(["merge-base", "HEAD", base]);
  const committed = git(["diff", "--name-only", `${mergeBase}..HEAD`]);
  const working = git(["diff", "--name-only", "HEAD"]);
  const untracked = git(["ls-files", "--others", "--exclude-standard"]);
  return [...new Set([committed, working, untracked].join("\n").split("\n").filter(Boolean))];
}

function main() {
  const base = process.argv.includes("--base") ? process.argv[process.argv.indexOf("--base") + 1] : "origin/dev";
  const changed = changedFiles(base);
  const dirs = execFileSync(join(ROOT, "infrastructure/scripts/affected-workspaces.sh"), {
    input: changed.join("\n"),
    encoding: "utf8",
  })
    .split("\n")
    .filter(Boolean);
  const steps = planGate(changed, dirs);
  if (process.argv.includes("--plan")) {
    for (const s of steps) console.log(s.label);
    return;
  }
  if (!steps.length) return void console.log("gate: nothing changed against " + base);
  let failed = 0;
  for (const s of steps) {
    const r = spawnSync(s.cmd, s.args, { cwd: ROOT, encoding: "utf8" });
    if (r.status === 0) console.log(`ok   ${s.label}`);
    else {
      failed++;
      console.log(`FAIL ${s.label}\n${r.stdout}${r.stderr}`);
    }
  }
  if (failed) {
    console.error(`gate: ${failed} step(s) failed`);
    process.exit(1);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
