import test from "node:test";
import assert from "node:assert/strict";
import { refusal, parseCompareUrl } from "./pr-open.mjs";

const ok = { ciState: "success", mergeable: true, existingPr: undefined, branch: "worktree-x", body: "## Summary\n\nDoes a thing." };

test("@CORE-688 AC1 a green, mergeable branch without a PR may be opened", () => {
  assert.equal(refusal(ok), null);
});

test("@CORE-688 AC2 red or unfinished CI, a conflict or an existing PR refuse", () => {
  assert.match(refusal({ ...ok, ciState: "failure" }), /not success/);
  assert.match(refusal({ ...ok, ciState: "in_progress" }), /not success/);
  assert.match(refusal({ ...ok, mergeable: false }), /merge cleanly/);
  assert.match(refusal({ ...ok, existingPr: "https://github.com/o/r/pull/1" }), /already exists/);
});

test("@CORE-688 AC3 the PR title and a filled body come from the compare URL; an empty Summary and shared branches refuse", () => {
  const { title, body } = parseCompareUrl("https://github.com/o/r/compare/dev...b?quick_pull=1&title=CORE-1%20Do%20it&body=%23%23%20Summary%0A%0AWhy.");
  assert.equal(title, "CORE-1 Do it");
  assert.equal(refusal({ ...ok, body }), null);
  assert.match(refusal({ ...ok, body: "## Summary\n\n## Type of change" }), /empty Summary/);
  assert.match(refusal({ ...ok, branch: "dev" }), /shared branch/);
});
