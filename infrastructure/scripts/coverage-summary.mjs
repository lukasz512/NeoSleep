#!/usr/bin/env node
/**
 * Coverage summary (CORE-391 / CORE-392).
 *
 * Reads coverage/<workspace>/coverage-summary.json (written by `pnpm coverage`,
 * see sharedCoverage() in vite.shared.ts) and prints one markdown table.
 * Informational: always exits 0 until CORE-394 turns on the thresholds.
 *
 * Usage: node infrastructure/scripts/coverage-summary.mjs [--dir coverage] [--summary <file>]
 *   --summary appends the table to a file (CI passes $GITHUB_STEP_SUMMARY).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** @param {{total: Record<string, {pct: number}>}} summary */
export function rowFor(name, summary) {
  const t = summary.total;
  const pct = (m) => (typeof m?.pct === "number" ? `${m.pct.toFixed(2)}%` : "n/a");
  return `| ${name} | ${pct(t.lines)} | ${pct(t.branches)} | ${pct(t.functions)} | ${pct(t.statements)} |`;
}

/** @param {string} dir directory holding <workspace>/coverage-summary.json */
export function buildTable(dir) {
  if (!fs.existsSync(dir)) return null;
  const rows = [];
  for (const name of fs.readdirSync(dir).sort()) {
    const file = path.join(dir, name, "coverage-summary.json");
    if (!fs.existsSync(file)) continue;
    rows.push(rowFor(name, JSON.parse(fs.readFileSync(file, "utf8"))));
  }
  if (rows.length === 0) return null;
  return [
    "| Workspace | Lines | Branches | Functions | Statements |",
    "|---|---|---|---|---|",
    ...rows,
  ].join("\n");
}

function main() {
  const args = process.argv.slice(2);
  const arg = (flag, fallback) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : fallback);
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const dir = path.resolve(repoRoot, arg("--dir", "coverage"));
  const table = buildTable(dir);
  if (!table) {
    console.log(`No coverage reports under ${dir}. Run \`pnpm coverage\` first.`);
    return;
  }
  const out = `## Coverage (informational)\n\n${table}\n`;
  console.log(out);
  const summaryFile = arg("--summary", "");
  if (summaryFile) fs.appendFileSync(summaryFile, `${out}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
