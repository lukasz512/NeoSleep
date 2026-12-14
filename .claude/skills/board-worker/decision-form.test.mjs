// CORE-505: the board-worker skill turns open product questions into a decision form,
// not a Blocked: card. The skill is prose, so these tests pin the sentences that carry the rule.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = dirname(fileURLToPath(import.meta.url));
const skill = readFileSync(join(DIR, "SKILL.md"), "utf8");
const enrich = readFileSync(join(DIR, "references/enrich.md"), "utf8");

test("@CORE-505 AC1 open product questions publish a decision form with a Decision needed comment", () => {
  assert.match(enrich, /run `\/decision-form`/);
  assert.match(enrich, /Decision needed:/);
  assert.doesNotMatch(enrich, /Move to `Blocked`/);
  assert.match(skill, /become a `\/decision-form` Artifact/);
});

test("@CORE-505 AC2 test-settled questions go under defaults, not asked", () => {
  assert.match(enrich, /A test can settle it/);
  assert.match(enrich, /under `defaults`/);
});

test("@CORE-505 AC3 a single path continues on the recommended defaults and says so", () => {
  assert.match(enrich, /Single path regardless of the answers/);
  assert.match(enrich, /continue on the recommended defaults/);
});

test("@CORE-505 AC4 a [decision-form] answer comment is read first on the next run", () => {
  assert.match(enrich, /latest comment starts with `\[decision-form\]` is read first/);
  assert.match(skill, /the next run reads the `\[decision-form\]` answer comment first/);
});

test("@CORE-505 AC5 compliance scope and self-check failures stay Blocked", () => {
  assert.match(enrich, /Compliance-sensitive scope \(step 4\) and self-check failures \(step 8\)[^.]*stay `Blocked:`/);
  assert.match(skill, /`Blocked:` comment with the card left in `building`/);
});

test("@CORE-505 AC4 selection also takes building cards with a [decision-form] answer", () => {
  assert.match(skill, /also take `building` cards whose latest comment starts with `\[decision-form\]`/);
});

test("@CORE-505 AC1 the Decision needed comment starts with the prefix and recommended options stay buildable", () => {
  assert.match(enrich, /starts exactly with `Decision needed:/);
  assert.match(enrich, /never recommend an option that needs always-blocked code/);
});
