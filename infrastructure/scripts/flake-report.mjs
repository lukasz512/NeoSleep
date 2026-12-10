#!/usr/bin/env node
// flake-report — failure rate per test and engine from Playwright JSON reports (CORE-58, CORE-450).
//
//   node infrastructure/scripts/flake-report.mjs [--image NAME] [--gate] report.json [more.json]   → markdown
//
// Used by .github/workflows/e2e-flake-hunt.yml for the job summary. Skipped results don't
// count as runs; failed, timedOut and interrupted count as failures.
// A test × engine pair that failed on EVERY run is `always` (a broken test: blocks with --gate);
// one that failed on only some runs is `intermittent` (a flake: reported, never blocks).
// English only (CLAUDE.md). No dependencies beyond Node.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const FAILED = new Set(["failed", "timedOut", "interrupted"]);

/** @returns {{test: string, project: string, runs: number, failures: number}[]} worst first */
export function flakeRows(report) {
  const rows = new Map();
  const visit = (suite) => {
    for (const spec of suite.specs ?? []) {
      const name = `${spec.file}:${spec.line} › ${spec.title}`;
      for (const t of spec.tests ?? []) {
        const key = `${name}\u0000${t.projectName}`;
        const row = rows.get(key) ?? { test: name, project: t.projectName, runs: 0, failures: 0 };
        for (const r of t.results ?? []) {
          if (r.status === "skipped") continue;
          row.runs += 1;
          if (FAILED.has(r.status)) row.failures += 1;
        }
        rows.set(key, row);
      }
    }
    for (const child of suite.suites ?? []) visit(child);
  };
  for (const suite of report.suites ?? []) visit(suite);
  return worstFirst([...rows.values()]);
}

const worstFirst = (rows) => rows.sort((a, b) => b.failures / (b.runs || 1) - a.failures / (a.runs || 1) || a.test.localeCompare(b.test));

/** "always" = failed on every run (a test bug); "intermittent" = failed on some runs (a flake); else "pass". */
export function classify(row) {
  if (row.failures === 0) return "pass";
  return row.failures === row.runs ? "always" : "intermittent";
}

/** Rows of several reports (the legs of one hunt), merged per test and engine. */
export function mergeRows(...lists) {
  const merged = new Map();
  for (const rows of lists) {
    for (const r of rows) {
      const key = `${r.test}\u0000${r.project}`;
      const cur = merged.get(key);
      if (cur) {
        cur.runs += r.runs;
        cur.failures += r.failures;
      } else merged.set(key, { ...r });
    }
  }
  return worstFirst([...merged.values()]);
}

export function flakeMarkdown(rows, image = "") {
  const title = `### Flake hunt${image ? ` on ${image}` : ""}`;
  const runs = rows.reduce((n, r) => n + r.runs, 0);
  const failing = rows.filter((r) => r.failures > 0);
  if (!failing.length) return `${title}\n\nNo failures: ${runs} runs across ${rows.length} test × engine pairs.\n`;
  const table = (list) =>
    `| Test | Engine | Failed | Rate |\n|---|---|---|---|\n${list.map((r) => `| ${r.test} | ${r.project} | ${r.failures} / ${r.runs} | ${Math.round((100 * r.failures) / r.runs)}% |`).join("\n")}\n`;
  const always = failing.filter((r) => classify(r) === "always");
  const flaky = failing.filter((r) => classify(r) === "intermittent");
  let out = `${title}\n\n${failing.length} of ${rows.length} test × engine pairs failed at least once (${runs} runs).\n`;
  if (always.length) out += `\n#### Always fails (${always.length}): a broken test, blocks\n\n${table(always)}`;
  if (flaky.length) out += `\n#### Fails sometimes (${flaky.length}): a flake, does not block\n\n${table(flaky)}`;
  return out;
}

function readReport(file) {
  try {
    return flakeRows(JSON.parse(readFileSync(file, "utf-8")));
  } catch {
    return null;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const gate = args.includes("--gate");
  const i = args.indexOf("--image");
  const image = i >= 0 ? args[i + 1] : "";
  const files = args.filter((a, j) => !a.startsWith("--") && j !== i + 1);
  if (!files.length) throw new Error("usage: flake-report.mjs [--image NAME] [--gate] <report.json>...");
  const lists = files.map(readReport).filter(Boolean);
  if (!lists.length) {
    process.stdout.write(`### Flake hunt${image ? ` on ${image}` : ""}\n\nNo report (the run stopped before Playwright wrote one).\n`);
    process.exit(gate ? 1 : 0);
  }
  const rows = mergeRows(...lists);
  process.stdout.write(flakeMarkdown(rows, image));
  if (gate && rows.some((r) => classify(r) === "always")) process.exit(1);
}
