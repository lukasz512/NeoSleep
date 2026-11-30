// Before/after on the board card (CORE-247). Run: node --test .claude/skills/ship-artifact/handover.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { beforeAfterLines, lightComment, normalizeBeforeAfter, postLight, renderWarning } from "./handover.mjs";

// CORE-300: the comment used to go first, so a refused move left it behind (twice on a retry).
test("a refused move posts no comment", async () => {
  const calls = [];
  const board = async (args) => {
    calls.push(args[0]);
    if (args[0] === "move") throw new Error("400: Needs Review needs an artifact link");
    return {};
  };
  await assert.rejects(postLight({ board, ticket: "CORE-1", comment: "done", status: "needs_review" }), /400/);
  assert.deepEqual(calls, ["move"]);
});

test("a light handover moves the ticket, then posts one comment", async () => {
  const calls = [];
  const board = async (args) => {
    calls.push(args);
    return args[0] === "move" ? { status: "needs_review" } : {};
  };
  const out = await postLight({ board, ticket: "CORE-1", comment: "done", status: "needs_review" });
  assert.deepEqual(calls, [["move", "CORE-1", "needs_review"], ["comment", "CORE-1", "--body", "done"]]);
  assert.deepEqual(out, { boardStatus: "needs_review", boardCommented: true });
});

// CORE-300 D3: the before/after is a field of the card, sent with the move.
test("a light handover writes the before/after into the card field", async () => {
  const calls = [];
  const board = async (args) => {
    calls.push(args);
    return { status: "needs_review" };
  };
  await postLight({ board, ticket: "CORE-1", comment: "done", beforeAfter: ["- Change: red → green", "- New: a void button"] });
  assert.deepEqual(calls[0], ["move", "CORE-1", "needs_review", "--before-after", "- Change: red → green\n- New: a void button"]);
});

test("a full beforeAfter table is used as it is", () => {
  const beforeAfter = { rows: [["Save", "grey", "blue"]] };
  assert.equal(normalizeBeforeAfter({ beforeAfter }), beforeAfter);
});

test("before + after is the shorthand for one changed element", () => {
  assert.deepEqual(normalizeBeforeAfter({ before: "polls CI", after: "one wait" }), { rows: [["Change", "polls CI", "one wait"]] });
});

test("added describes a new element", () => {
  assert.deepEqual(normalizeBeforeAfter({ added: "usage report" }), { columns: ["New"], rows: [["usage report"]] });
});

test("no before/after at all is null, so the caller can refuse", () => {
  assert.equal(normalizeBeforeAfter({ before: "only one side" }), null);
  assert.equal(normalizeBeforeAfter({ beforeAfter: { rows: [] } }), null);
  assert.equal(normalizeBeforeAfter(), null);
});

test("rows become plain-text lines: html stripped, object cells read by their text", () => {
  const lines = beforeAfterLines({ rows: [["Save button", "<b>grey</b>", { text: "blue", tone: "good" }]] });
  assert.deepEqual(lines, ["- Save button: grey → blue"]);
});

test("a new element and a two-column row read naturally", () => {
  assert.deepEqual(beforeAfterLines({ rows: [["usage report"]] }), ["- New: usage report"]);
  assert.deepEqual(beforeAfterLines({ rows: [["grey", "blue"]] }), ["- grey → blue"]);
});

test("long tables are capped and the rest is counted", () => {
  const rows = Array.from({ length: 7 }, (_, i) => [`case ${i}`, "a", "b"]);
  const lines = beforeAfterLines({ rows }, 5);
  assert.equal(lines.length, 6);
  assert.equal(lines.at(-1), "+2 more in the Artifact");
});

test("no table gives no lines", () => {
  assert.deepEqual(beforeAfterLines(null), []);
});

test("the light comment carries summary, before/after, PR and branch", () => {
  const text = lightComment({ summary: "CI is waited on <b>once</b>.", lines: ["- Change: polls → one wait"], pr: "https://github.com/o/r/compare/dev...b", branch: "worktree-core-1-x" });
  assert.equal(
    text,
    ["CI is waited on once.", "", "Before → after:", "- Change: polls → one wait", "", "PR: https://github.com/o/r/compare/dev...b", "Branch: `worktree-core-1-x`"].join("\n")
  );
});

test("renders are free twice, then warned about", () => {
  assert.equal(renderWarning(1), null);
  assert.equal(renderWarning(2), null);
  assert.match(renderWarning(3), /render #3/);
});
