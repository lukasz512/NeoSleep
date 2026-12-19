// Pure helpers for the handover text (CORE-247): the before/after of a change has to be
// readable on the board card itself, without opening the Artifact. build.mjs runs its CLI
// on import, so what the tests need lives here.
// English only (CLAUDE.md). No dependencies beyond Node.

import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const plain = (value) =>
  String((value && typeof value === "object" ? value.text : value) ?? "")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();

/**
 * One shape for every way a change states its before/after: the full `beforeAfter` table,
 * the `before` + `after` shorthand for a changed element, or `added` for a new one.
 * Null when the content has none of them.
 */
export function normalizeBeforeAfter(c = {}) {
  if (c.beforeAfter?.rows?.length) return c.beforeAfter;
  if (c.before && c.after) return { rows: [["Change", c.before, c.after]] };
  if (c.added) return { columns: ["New"], rows: [[c.added]] };
  return null;
}

/** The table as plain-text lines for a board comment; rows beyond `max` are counted, not listed. */
export function beforeAfterLines(ba, max = 5) {
  if (!ba?.rows?.length) return [];
  const lines = ba.rows.slice(0, max).map((row) => {
    const cells = row.map(plain);
    if (cells.length === 1) return `- New: ${cells[0]}`;
    if (cells.length === 2) return `- ${cells[0]} → ${cells[1]}`;
    return `- ${cells[0]}: ${cells.slice(1, -1).join(" / ")} → ${cells.at(-1)}`;
  });
  if (ba.rows.length > max) lines.push(`+${ba.rows.length - max} more in the Artifact`);
  return lines;
}

/** The one board comment of a light (non-UI) handover. */
export function lightComment({ summary, lines = [], pr, branch }) {
  return [plain(summary), ...(lines.length ? ["", "Before → after:", ...lines] : []), "", `PR: ${pr}`, `Branch: \`${branch}\``].join("\n");
}

/**
 * The marker's testCoverageMap ({ac, tests:["file › name"]}) in the board's ac_map shape (CORE-329).
 * The quality gate is green at handover, so each listed test counts as passed.
 */
export function acMapFromCoverage(map) {
  if (!Array.isArray(map)) return [];
  return map
    .filter((e) => e && typeof e.ac === "string" && e.ac.trim())
    .map((e) => ({
      ac: e.ac.slice(0, 500),
      tests: (Array.isArray(e.tests) ? e.tests : []).map((t) => {
        const text = String(typeof t === "string" ? t : (t?.name ?? "")).slice(0, 500);
        const file = text.includes(" › ") ? text.split(" › ")[0] : text;
        return { name: text, file, status: "pass" };
      }),
    }));
}

/**
 * A light handover on the board (CORE-300). The before/after goes into the card's own field with
 * the move (D3): it is what lets a change without an Artifact page reach Needs Review. The move
 * goes first, so a refused one (no ci link, wrong status) leaves no comment behind.
 */
export async function postLight({ board, ticket, comment, beforeAfter = [], status = "needs_review", acMap = [] }) {
  const quiet = { log: () => {} };
  const text = beforeAfter.join("\n").slice(0, 2000);
  const dir = acMap.length ? mkdtempSync(join(tmpdir(), "ac-map-")) : null;
  let moved;
  try {
    const args = ["move", ticket, status, ...(text ? ["--before-after", text] : [])];
    if (dir) {
      const file = join(dir, "ac-map.json");
      writeFileSync(file, JSON.stringify(acMap));
      args.push("--ac-map", file);
    }
    moved = await board(args, quiet);
  } finally {
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
  await board(["comment", ticket, "--body", comment], quiet);
  return { boardStatus: moved.status, boardCommented: true };
}

/** A warning from the third render of the same ticket on: each one re-reads the whole context. */
export function renderWarning(renders) {
  return renders > 2
    ? `render #${renders} for this ticket: every render + publish is another full-context turn. Batch the remaining fixes into one last render (ship-artifact: render once after the push, publish at most twice).`
    : null;
}

/** CORE-647: the Artifact's version = how many times this ticket was rendered (first render = 1). */
export function artifactVersion(previousDraft, ticket) {
  return (previousDraft?.ticket === ticket ? (previousDraft.renders ?? 1) : 0) + 1;
}
