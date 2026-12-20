#!/usr/bin/env node
// red-on-base — proves "the new test is red on the old code" by running it there (CORE-497).
//
//   node infrastructure/scripts/red-on-base.mjs <TICKET> [--base dev]
//     → checks out the merge-base in a throwaway worktree, copies this branch's new/changed test
//       files over it, runs them, and writes `redOnBase` (true only when they ran and failed)
//       into .claude/local/artifacts/<TICKET>.json. Exit 0 when proven red, 1 when not.
//
// English only (CLAUDE.md).

import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isTestFile, redOnBaseVerdict } from "./done-gate.mjs";

const git = (args, cwd) => execFileSync("git", args, { encoding: "utf-8", cwd }).trim();

/** vitest specs (the ones with a package to run them) grouped by workspace root, e.g. apps/api. */
export function groupByWorkspace(files) {
  const groups = new Map();
  for (const f of files.filter(isTestFile)) {
    const m = /^((?:apps|packages)\/[^/]+)\/(.+\.(?:spec|test)\.[cm]?[jt]sx?)$/.exec(f);
    if (!m) continue;
    groups.set(m[1], [...(groups.get(m[1]) ?? []), m[2]]);
  }
  return groups;
}

/** Tooling tests (`node --test`, *.test.mjs outside the workspaces), e.g. infrastructure/scripts/x.test.mjs (CORE-547). */
export function nodeTestFiles(files) {
  return files.filter((f) => isTestFile(f) && /\.test\.mjs$/.test(f) && !/^(?:apps|packages)\//.test(f));
}

function main() {
  const ticket = process.argv[2];
  if (!ticket) throw new Error("usage: red-on-base.mjs <TICKET> [--base dev]");
  const baseName = process.argv.includes("--base") ? process.argv[process.argv.indexOf("--base") + 1] : "dev";
  const root = git(["rev-parse", "--show-toplevel"]);
  const base = git(["merge-base", "HEAD", `origin/${baseName}`], root);
  const changed = git(["diff", "--name-only", "--diff-filter=AM", base, "HEAD"], root).split("\n").filter(Boolean);
  const groups = groupByWorkspace(changed);
  const nodeTests = nodeTestFiles(changed);
  const tmp = mkdtempSync(join(tmpdir(), "red-on-base-"));
  const wt = join(tmp, "wt");
  let exitCode = 0;
  let ran = false;
  try {
    git(["worktree", "add", "--detach", wt, base], root);
    for (const [workspace, specs] of groups) {
      for (const spec of specs) {
        mkdirSync(dirname(join(wt, workspace, spec)), { recursive: true });
        cpSync(join(root, workspace, spec), join(wt, workspace, spec));
      }
      for (const nm of ["node_modules", join(workspace, "node_modules")]) {
        if (existsSync(join(root, nm)) && !existsSync(join(wt, nm))) symlinkSync(join(root, nm), join(wt, nm));
      }
      const res = spawnSync("pnpm", ["exec", "vitest", "run", ...specs], { cwd: join(wt, workspace), stdio: "inherit" });
      ran = true;
      if (res.status !== 0) exitCode = res.status ?? 1;
    }
    if (nodeTests.length) {
      for (const f of nodeTests) {
        mkdirSync(dirname(join(wt, f)), { recursive: true });
        cpSync(join(root, f), join(wt, f));
      }
      if (existsSync(join(root, "node_modules")) && !existsSync(join(wt, "node_modules"))) symlinkSync(join(root, "node_modules"), join(wt, "node_modules"));
      const res = spawnSync("node", ["--test", ...nodeTests], { cwd: wt, stdio: "inherit" });
      ran = true;
      if (res.status !== 0) exitCode = res.status ?? 1;
    }
  } finally {
    try {
      git(["worktree", "remove", "--force", wt], root);
    } catch {
      rmSync(wt, { recursive: true, force: true });
    }
  }
  const red = redOnBaseVerdict({ exitCode, ran });
  const file = join(root, ".claude/local/artifacts", `${ticket}.json`);
  mkdirSync(dirname(file), { recursive: true });
  const marker = existsSync(file) ? JSON.parse(readFileSync(file, "utf-8")) : {};
  writeFileSync(file, JSON.stringify({ ...marker, redOnBase: red }, null, 2));
  console.log(`${ticket}: redOnBase = ${red}${ran ? "" : " (no vitest specs or node --test files found to run on the base)"}`);
  process.exit(red ? 0 : 1);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
