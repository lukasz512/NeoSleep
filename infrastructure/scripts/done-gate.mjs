#!/usr/bin/env node
// done-gate — the Definition of Done check (CORE-388). One checklist (.claude/done-checklist.json),
// one pure evaluate(): the SessionEnd hook, `pnpm board close` and board-verify all call it.
//
//   node infrastructure/scripts/done-gate.mjs <TICKET> [--base dev] [--facts <file.json>]
//
// Prints the gaps and exits 1 when any item is missing. English only (CLAUDE.md).

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const CHECKLIST_URL = new URL("../../.claude/done-checklist.json", import.meta.url);
export const CHECKLIST = JSON.parse(readFileSync(CHECKLIST_URL, "utf-8"));

const DOCS = CHECKLIST.docsOnlyPatterns.map((p) => new RegExp(p));
const TEST_FILE = /(\.(spec|test)\.[cm]?[jt]sx?$)|(^|\/)e2e\//;

export const isTestFile = (f) => TEST_FILE.test(f);

/** True when every changed file is documentation (and there is at least one). */
export function isDocsOnly(files) {
  return files.length > 0 && files.every((f) => DOCS.some((re) => re.test(f)));
}

/**
 * Commits oldest → newest. True when a test file is touched in a commit no later than the first
 * commit that touches a non-test, non-docs file (a test written first, or together with the code).
 */
export function commitOrder(commits) {
  let sawTest = false;
  for (const c of commits) {
    if (c.files.some(isTestFile)) sawTest = true;
    const codeFiles = c.files.filter((f) => !isTestFile(f) && !DOCS.some((re) => re.test(f)));
    if (codeFiles.length > 0) return sawTest;
  }
  return sawTest;
}

/** facts → { ok, missing: [{id, text}] } against the shared checklist. */
export function evaluate(facts) {
  const failed = new Set();
  const docsOnly = isDocsOnly(facts.changedFiles ?? []);
  const exempt = docsOnly ? new Set(CHECKLIST.docsOnlyExempt) : new Set();

  if (!facts.storyAcs || !facts.acsTested) failed.add("story_acs");
  if (!facts.newTest || facts.redOnBase !== true || facts.testCommitFirst !== true) failed.add("new_test");
  if (!facts.testsGreen || !facts.ciGreen) failed.add("tests_green");
  if (!facts.reviewed || (facts.openAlerts ?? 0) > 0) failed.add("reviewed");
  if (!facts.handover || (facts.openDecisions ?? 0) > 0) failed.add("handover");
  if (!facts.landed || !facts.devVerified) failed.add("landed");
  if ((facts.labels ?? []).includes("hold")) failed.add("no_hold");

  const missing = CHECKLIST.items.filter((i) => failed.has(i.id) && !exempt.has(i.id)).map(({ id, text }) => ({ id, text }));
  return { ok: missing.length === 0, missing };
}

function git(args, cwd) {
  return execFileSync("git", args, { encoding: "utf-8", cwd }).trim();
}

/**
 * What git can tell: changed files and the commits (oldest first) since the base.
 * CORE-530: the file list is a three-dot diff (against the merge-base). A two-dot diff compares the
 * two trees, so after the merge, once dev moved on, it listed everything dev gained and the frozen
 * facts never applied.
 */
export function gitFacts(base = "dev", cwd = undefined) {
  const range = `origin/${base}..HEAD`;
  const changedFiles = git(["diff", "--name-only", `origin/${base}...HEAD`], cwd).split("\n").filter(Boolean);
  const shas = git(["rev-list", "--reverse", range], cwd).split("\n").filter(Boolean);
  const commits = shas.map((sha) => ({ sha, files: git(["show", "--name-only", "--format=", sha], cwd).split("\n").filter(Boolean) }));
  return {
    changedFiles,
    newTest: changedFiles.some(isTestFile),
    testCommitFirst: commitOrder(commits),
  };
}

/**
 * CORE-497: once the branch is merged, origin/dev..HEAD is empty and the diff facts vanish. The facts
 * frozen at needs_review (marker.frozen) stand in then; a live, non-empty diff always wins.
 */
export function mergeGitFacts(live, frozen) {
  if ((live.changedFiles ?? []).length === 0 && frozen && (frozen.changedFiles ?? []).length > 0) return frozen;
  return live;
}

/** CORE-497: the red-on-base verdict comes from running the new tests on the old code, never from a typed flag. */
export function redOnBaseVerdict({ exitCode, ran }) {
  return ran === true && exitCode !== 0;
}

/** What the board itself knows about a ticket: the server's view wins over anything a session claims. */
export function itemFacts(item) {
  const links = item.links ?? [];
  const acMap = Array.isArray(item.ac_map) ? item.ac_map : [];
  const acsOk = acMap.length > 0 && acMap.every((a) => (a.tests ?? []).length > 0);
  return {
    storyAcs: acMap.length > 0,
    acsTested: acsOk,
    ciGreen: links.some((l) => l.kind === "ci" && ["pass", "passed"].includes(l.state)),
    handover: links.some((l) => l.kind === "artifact") && Boolean((item.before_after ?? "").trim()),
    landed: ["dev", "prod"].includes(item.git_state),
    devVerified: item.verify_state === "pass",
    labels: item.labels ?? [],
  };
}

/** The ship-artifact marker carries what only the session knows (CI, review, handover, verify). */
export function markerFacts(ticket) {
  const file = new URL(`../../.claude/local/artifacts/${ticket}.json`, import.meta.url);
  if (!existsSync(file)) return {};
  return JSON.parse(readFileSync(file, "utf-8"));
}

/** CORE-497: freeze the diff facts into the marker while the branch still differs from dev (call at needs_review). */
export function freezeFacts(ticket, base = "dev") {
  const file = new URL(`../../.claude/local/artifacts/${ticket}.json`, import.meta.url);
  const live = gitFacts(base);
  if (live.changedFiles.length === 0) return false;
  mkdirSync(dirname(fileURLToPath(file)), { recursive: true });
  writeFileSync(file, JSON.stringify({ ...markerFacts(ticket), frozen: live }, null, 2));
  return true;
}

/** Live git facts, with the frozen ones standing in once the merge has emptied the diff. */
export function gateGitFacts(ticket, base = "dev") {
  return mergeGitFacts(gitFacts(base), markerFacts(ticket).frozen);
}

async function main() {
  const args = process.argv.slice(2);
  const ticket = args.find((a) => !a.startsWith("--"));
  const opt = (name) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? args[i + 1] : undefined;
  };
  if (!ticket) throw new Error("usage: done-gate.mjs <TICKET> [--base dev] [--facts file.json]");
  const facts = opt("facts") ? JSON.parse(readFileSync(opt("facts"), "utf-8")) : { ...markerFacts(ticket), ...gateGitFacts(ticket, opt("base") ?? "dev") };
  const result = evaluate(facts);
  if (result.ok) {
    console.log(`${ticket}: every Definition-of-Done item is met`);
    return;
  }
  console.log(`${ticket}: ${result.missing.length} item(s) missing`);
  for (const m of result.missing) console.log(`  - ${m.id}: ${m.text}`);
  process.exit(1);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => {
    console.error(`done-gate: ${err.message}`);
    process.exit(1);
  });
}
