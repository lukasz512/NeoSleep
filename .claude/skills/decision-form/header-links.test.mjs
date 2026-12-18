// node --test .claude/skills/decision-form/header-links.test.mjs
// CORE-636: every decision form carries PR · Board · VS Code in its header.
import { test } from "node:test";
import assert from "node:assert/strict";
import { headerLinks, vscodeUrlOf } from "./header-links.mjs";

test("@CORE-636 header: PR (ghost until pushed), Board and VS Code, in that order", () => {
  const { html, errors } = headerLinks({ ticket: "CORE-636", sessionId: "abc" });
  assert.deepEqual(errors, []);
  assert.match(html, /PR link after push[\s\S]*Board[\s\S]*VS Code/);
  assert.match(html, /item=CORE-636/);
  assert.ok(html.includes(vscodeUrlOf("abc")));
});

test("@CORE-636 header: a pushed branch turns the PR slot into a primary button", () => {
  const { html } = headerLinks({ ticket: "CORE-636", sessionId: "abc", prUrl: "https://github.com/x/y/compare/dev...b" });
  assert.match(html, /class="btn primary" href="https:\/\/github\.com\/x\/y\/compare/);
});

test("@CORE-636 header: no ticket or no session is an error, never a silent bare header", () => {
  assert.match(headerLinks({ sessionId: "abc" }).errors.join(), /ticket/);
  assert.match(headerLinks({ ticket: "CORE-1" }).errors.join(), /SESSION_ID/);
});
