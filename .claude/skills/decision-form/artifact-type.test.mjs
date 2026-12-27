import { test } from "node:test";
import assert from "node:assert/strict";
import { postMergeOutcome, appBadge, ARTIFACT_TYPES, bandCss, bandHtml, validateHeader, versionLine } from "./artifact-type.mjs";

test("@CORE-695 AC1 all 8 types render the same band with their own colour", () => {
  assert.equal(Object.keys(ARTIFACT_TYPES).length, 8);
  for (const type of Object.keys(ARTIFACT_TYPES)) {
    const html = bandHtml({ type, status: "waiting", version: 1, change: "x" }, { build: "abc1234", date: "20.12" });
    assert.match(html, /class="chip"/);
    assert.match(html, /class="state"/);
    assert.match(html, new RegExp(`--t-${type}`));
    assert.match(bandCss(), new RegExp(`--t-${type}:#`));
  }
});

test("@CORE-695 AC2 version line is v<n> · build · date · change", () => {
  assert.equal(versionLine({ version: 3, build: "a1b2c3d", date: "20.12", change: "added a cost row" }), "v3 · build a1b2c3d · 20.12 · added a cost row");
});

test("@CORE-695 AC1 a bad type, status or version is rejected", () => {
  assert.equal(validateHeader({ type: "ui", status: "done", version: 2 }).length, 0);
  assert.ok(validateHeader({ type: "nope" }).length);
  assert.ok(validateHeader({ type: "ui", status: "later" }).length);
  assert.ok(validateHeader({ type: "ui", version: 0 }).length);
});

test("@CORE-695 AC1 dark values exist under both dark selectors", () => {
  const css = bandCss();
  assert.match(css, /prefers-color-scheme: dark/);
  assert.match(css, /data-theme="dark"/);
});

test("@CORE-695 AC2 the app badge shows DEV <version>.<build> only once a deploy build exists", () => {
  assert.equal(appBadge({ version: "1.2.0", appBuild: 705 }), "DEV 1.2.0.705");
  assert.equal(appBadge({ version: "1.2.0" }), "");
  assert.match(bandHtml({ type: "ui", version: 1 }, { build: "abc", app: "DEV 1.2.0.705" }), /class="appver">DEV 1\.2\.0\.705/);
  assert.doesNotMatch(bandHtml({ type: "ui", version: 1 }, { build: "abc" }), /appver"/);
});

test("@CORE-695 AC2 the version line carries the PR number once there is one, and a working status exists", () => {
  assert.equal(versionLine({ version: 2, build: "a1b2c3d", pr: 771 }), "v2 · build a1b2c3d · PR 771");
  assert.equal(validateHeader({ type: "ui", status: "working" }).length, 0);
});

test("@CORE-695 AC4 a green run after the merge gives one 'tests passed' notice and a done status", () => {
  const o = postMergeOutcome("success");
  assert.deepEqual([o.status, o.alert], ["done", false]);
  assert.match(o.notice, /passed/);
});

test("@CORE-695 AC5 a red run after the merge raises an alert and blocks the artifact", () => {
  const o = postMergeOutcome("failure");
  assert.deepEqual([o.status, o.alert], ["blocked", true]);
  assert.match(bandHtml({ type: "change", status: o.status, version: 2 }, { build: "abc" }), /■ Blocked/);
});
