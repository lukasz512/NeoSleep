#!/usr/bin/env node
// ci-autopilot (CORE-684) — what a session does when CI is red, decided by code and not by whoever
// sees the red first. ci-wait calls it after a red run:
//
//   classify → decide → (rerun | fix | escalate | note) → marker + one board comment
//
// Rules come from .claude/ci-autofix.json (maxFixAttempts, allowedFixScope, autopilot.*). The
// classification is written to the ship marker (.claude/local/artifacts/<TICKET>.json) as
// `ciAutopilot`, so the Stop hook and the handover read it from there.
//
// English only (CLAUDE.md). No dependencies beyond Node.

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseFailures, RULES } from "./ci-status.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const TEST_FILE = /([\w@./-]+\.(?:spec|test)\.[cm]?[jt]sx?)/;

/** Path of the spec file named inside a failure line, or null. */
export function testFileOf(failure) {
  return TEST_FILE.exec(failure)?.[1] ?? null;
}

const stem = (file) => file.split("/").pop().replace(/\.(?:spec|test)\.[cm]?[jt]sx?$|\.[cm]?[jt]sx?$|\.vue$/, "");

/** A failing spec touches the diff when the spec itself changed, or a source file with the same stem did. */
export function touchesDiff(failure, branchFiles) {
  const file = testFileOf(failure);
  if (!file) return false;
  const base = file.split("/").pop();
  return branchFiles.some((f) => f === file || f.endsWith(`/${file}`) || f.split("/").pop() === base || stem(f) === stem(file));
}

/**
 * @param {{ failures: string[], failedSteps?: string[], branchFiles: string[], devFailures: string[] | null,
 *           quarantine?: { test: string, ticket: string }[], rerunDone?: boolean }} input
 * @returns {{ classification: "branch-caused" | "red-on-dev" | "flake", evidence: string[] }}
 */
export function classify({ failures, failedSteps = [], branchFiles, devFailures, quarantine = [], rerunDone = false }) {
  if (failures.length === 0) {
    // A red step with no test names (build, lint, typecheck) has no flake signature: it is the branch's to fix.
    return { classification: "branch-caused", evidence: [`no failing tests parsed; failed steps: ${failedSteps.join(", ") || "unknown"}`] };
  }
  const onDev = new Set(devFailures ?? []);
  const evidence = [];
  const mine = [];
  const rest = [];
  for (const f of failures) {
    if (onDev.has(f)) evidence.push(`red on dev too: ${f}`);
    else rest.push(f);
  }
  if (rest.length === 0) return { classification: "red-on-dev", evidence };
  for (const f of rest) {
    if (touchesDiff(f, branchFiles)) {
      mine.push(f);
      evidence.push(`touches the branch diff: ${f}`);
    } else evidence.push(`not in the branch diff, not red on dev: ${f}`);
  }
  if (mine.length > 0) return { classification: "branch-caused", evidence };
  if (rerunDone) {
    evidence.push("still red after the one rerun: reclassified from flake");
    return { classification: "branch-caused", evidence };
  }
  const known = rest.filter((f) => quarantine.some((q) => f.includes(q.test)));
  if (known.length) evidence.push(`on the quarantine list: ${known.join("; ")}`);
  return { classification: "flake", evidence };
}

/**
 * The next move. `failedRuns` is ci-status's count of red commits (the first red is the push,
 * every later one a failed fix), so attempt n is failedRuns and the loop is spent past maxFixAttempts.
 */
export function decide({ classification, failedRuns, maxFixAttempts = RULES.maxFixAttempts, rerunDone = false, autopilot = RULES.autopilot ?? {} }) {
  if (classification === "red-on-dev") return { action: "note", reason: "red on dev too; not this branch's to fix" };
  if (classification === "flake") {
    if (autopilot.rerunFlakesOnce !== false && !rerunDone) return { action: "rerun", reason: "flake: one rerun of the failed jobs" };
    return { action: "escalate", reason: "flake reruns are off or spent" };
  }
  if (failedRuns > maxFixAttempts) return { action: "escalate", reason: `still red after ${maxFixAttempts} fix attempts` };
  const last = failedRuns >= maxFixAttempts;
  return {
    action: autopilot.ciFixerOnLastAttempt === true && last ? "fix-agent" : "fix",
    attempt: failedRuns,
    of: maxFixAttempts,
    reason: `branch-caused: fix attempt ${failedRuns} of ${maxFixAttempts}`,
  };
}

/** The one line that goes first on the board comment. */
export function verdictLine({ classification, action, attempt, of }) {
  const label = { "red-on-dev": "red on dev too", flake: "flake", "branch-caused": "my diff" }[classification];
  const next = { rerun: "rerunning once", note: "no fix needed here", escalate: "escalated to Łukasz", fix: `fix attempt ${attempt}/${of}`, "fix-agent": `last fix attempt ${attempt}/${of} by ci-fixer` }[action];
  return `CI red: ${label} → ${next}`;
}

export function commentText({ status, classification, evidence, decision }) {
  const lines = [
    verdictLine({ classification, ...decision }),
    "",
    `Run: ${status.runUrl ?? "n/a"} @ ${String(status.sha).slice(0, 7)}`,
    ...evidence.map((e) => `- ${e}`),
  ];
  if (decision.action === "escalate") lines.push("", "Fix attempts are spent or reruns are off; a human decision is needed.");
  return lines.join("\n");
}

/** Writes `ciAutopilot` into the marker, keeping every other key. */
export function recordAutopilot(markerFile, entry) {
  let marker = {};
  try {
    marker = JSON.parse(readFileSync(markerFile, "utf-8"));
  } catch {
    // benign: no marker yet
  }
  const previous = marker.ciAutopilot?.sha === entry.sha ? marker.ciAutopilot : {};
  const next = { ...previous, ...entry };
  writeFileSync(markerFile, JSON.stringify({ ...marker, ciAutopilot: next }, null, 2));
  return next;
}

export function readMarker(markerFile) {
  try {
    return JSON.parse(readFileSync(markerFile, "utf-8"));
  } catch {
    // benign: no marker yet
    return {};
  }
}

export function loadQuarantine(file = join(HERE, "../../.claude/ci-quarantine.json")) {
  try {
    const list = JSON.parse(readFileSync(file, "utf-8")).tests ?? [];
    // A quarantine entry without a ticket is a silent skip in disguise; refuse it.
    return list.filter((q) => q.test && q.ticket);
  } catch {
    // benign: no quarantine list yet
    return [];
  }
}

/**
 * The whole step, with every outside call injectable. Returns the recorded entry.
 * `gh(args)` runs the GitHub CLI; `comment(text)` posts on the board; `devFailures()` names the
 * tests red on the latest completed dev run (null when unknown).
 */
export function runAutopilot({ status, branchFiles, devFailures, quarantine, markerFile, gh, comment, move = () => {}, now = () => new Date().toISOString() }) {
  const marker = readMarker(markerFile);
  const prior = marker.ciAutopilot?.sha === status.sha ? marker.ciAutopilot : {};
  const rerunDone = Boolean(prior.rerunAt);
  const { classification, evidence } = classify({
    failures: status.failures ?? [],
    failedSteps: status.failedSteps ?? [],
    branchFiles,
    devFailures: devFailures(),
    quarantine,
    rerunDone,
  });
  const decision = decide({ classification, failedRuns: status.failedRuns ?? 1, rerunDone });
  const entry = { sha: status.sha, classification, evidence, action: decision.action, reason: decision.reason, at: now() };
  if (decision.attempt) entry.attempt = decision.attempt;
  if (decision.action === "rerun") {
    gh(["run", "rerun", String(status.runId), "--failed"]);
    entry.rerunAt = now();
  }
  if (decision.action === "escalate") entry.escalatedAt = now();
  const recorded = recordAutopilot(markerFile, entry);
  comment(commentText({ status, classification, evidence, decision }));
  // ci-autofix.json board.exhaustedStatus: a spent loop leaves Building and waits for a human.
  if (decision.action === "escalate") move(RULES.board.exhaustedStatus);
  return recorded;
}

const runGit = (...args) => execFileSync("git", args, { encoding: "utf-8" }).trim();
const runGh = (args) => execFileSync("gh", args, { encoding: "utf-8", maxBuffer: 64 * 1024 * 1024 });

/** Failing tests of the newest completed run of the CI workflow on dev, or null when GitHub can't say. */
export function devFailuresFromGh(gh = runGh) {
  try {
    const runs = JSON.parse(gh(["run", "list", "--workflow", RULES.workflow, "--branch", "dev", "--status", "completed", "--limit", "1", "--json", "databaseId,conclusion"]));
    if (runs.length === 0) return null;
    if (runs[0].conclusion === "success") return [];
    return parseFailures(gh(["run", "view", String(runs[0].databaseId), "--log-failed"]));
  } catch {
    // benign: no answer from GitHub means "unknown", which classify treats as "not red on dev"
    return null;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  // CLI: node ci-autopilot.mjs --status '<ci-status JSON>' --ticket CORE-684  (ci-wait passes both)
  const arg = (name) => {
    const i = process.argv.indexOf(`--${name}`);
    return i > 0 ? process.argv[i + 1] : undefined;
  };
  const status = JSON.parse(arg("status") ?? "{}");
  const ticket = arg("ticket");
  const root = runGit("rev-parse", "--show-toplevel");
  const branchFiles = runGit("diff", "--name-only", "origin/dev...HEAD").split("\n").filter(Boolean);
  const markerFile = join(root, ".claude/local/artifacts", `${ticket}.json`);
  const entry = runAutopilot({
    status,
    branchFiles,
    devFailures: () => devFailuresFromGh(),
    quarantine: loadQuarantine(),
    markerFile,
    gh: runGh,
    comment: (text) => execFileSync("pnpm", ["board", "comment", ticket, text], { cwd: root, stdio: "ignore" }),
    move: (to) => execFileSync("pnpm", ["board", "move", ticket, to], { cwd: root, stdio: "ignore" }),
  });
  process.stdout.write(JSON.stringify(entry) + "\n");
}
