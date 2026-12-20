#!/usr/bin/env node
// CORE-688 (A4): Claude opens the PR to dev once CI is green; Lukasz only merges.
//   pnpm pr:open --title <t> --summary <s> [--kind <k>] [--rollback <text>]
// Title and body come from `build.mjs pr-url`, so the template is always filled.
// Refuses when CI on HEAD is not green, the branch does not merge cleanly, or a PR exists.
// It never merges and never pushes.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Split a compare URL into the PR title and body. */
export function parseCompareUrl(url) {
  const q = new URL(url).searchParams;
  return { title: q.get("title") ?? "", body: q.get("body") ?? "" };
}

/** Why the PR must not be opened yet, or null when it may be. Pure. */
export function refusal({ ciState, mergeable, existingPr, branch, body }) {
  if (["dev", "prod"].includes(branch)) return `branch ${branch} is a shared branch`;
  if (existingPr) return `a PR already exists: ${existingPr}`;
  if (ciState !== "success") return `CI on HEAD is ${ciState || "not finished"}, not success`;
  if (!mergeable) return "the branch does not merge cleanly into origin/dev; merge dev into it first";
  if (!/## Summary\s+(?!#)\S/.test(body)) return "the PR body has an empty Summary";
  return null;
}

const run = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, encoding: "utf8" }).trim();

function arg(name) {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : undefined;
}

function main() {
  const branch = run("git", ["rev-parse", "--abbrev-ref", "HEAD"]);
  const sha = run("git", ["rev-parse", "HEAD"]);
  const prArgs = ["pr-url", "--title", arg("--title") ?? "", "--summary", arg("--summary") ?? "", "--kind", arg("--kind") ?? "infra"];
  if (arg("--rollback")) prArgs.push("--rollback", arg("--rollback"));
  const { title, body } = parseCompareUrl(run("node", [".claude/skills/ship-artifact/build.mjs", ...prArgs]).split("\n").pop());
  const runs = JSON.parse(run("gh", ["run", "list", "--workflow", "ci.yml", "--branch", branch, "--commit", sha, "--json", "conclusion,status", "--limit", "1"]) || "[]");
  const ciState = runs[0] ? (runs[0].status === "completed" ? runs[0].conclusion : runs[0].status) : "";
  let mergeable = true;
  try {
    execFileSync("git", ["merge-tree", "--write-tree", "origin/dev", "HEAD"], { cwd: ROOT, stdio: "ignore" });
  } catch {
    mergeable = false;
  }
  const existing = JSON.parse(run("gh", ["pr", "list", "--head", branch, "--state", "open", "--json", "url"]) || "[]")[0]?.url;
  const why = refusal({ ciState, mergeable, existingPr: existing, branch, body });
  if (why) {
    console.error(`pr:open refused: ${why}`);
    process.exit(1);
  }
  console.log(run("gh", ["pr", "create", "--base", "dev", "--head", branch, "--title", title, "--body", body]));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
