import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gitFacts } from "./done-gate.mjs";
import { touchedAlertCount, reviewEvidence } from "./review-evidence.mjs";

// CORE-530: a merged branch must stop counting as "changed" even after dev moves on.
test("@CORE-530 AC1 once the branch is merged and dev moves on, the live diff is empty", () => {
  const dir = mkdtempSync(join(tmpdir(), "gate-"));
  const run = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf-8" }).trim();
  run("init", "-q", "-b", "dev");
  run("config", "user.email", "t@t");
  run("config", "user.name", "t");
  writeFileSync(join(dir, "a.txt"), "1");
  run("add", ".");
  run("commit", "-qm", "base");
  run("checkout", "-qb", "feat");
  writeFileSync(join(dir, "a.spec.ts"), "x");
  run("add", ".");
  run("commit", "-qm", "test");
  run("checkout", "-q", "dev");
  run("merge", "-q", "--no-ff", "feat", "-m", "merge");
  writeFileSync(join(dir, "b.txt"), "later");
  run("add", ".");
  run("commit", "-qm", "dev moves on");
  run("update-ref", "refs/remotes/origin/dev", "dev");
  run("checkout", "-q", "feat");
  assert.deepEqual(gitFacts("dev", dir).changedFiles, []);
});

test("@CORE-530 AC2 review evidence counts open alerts only on files the branch touched", () => {
  const alerts = [{ most_recent_instance: { location: { path: "apps/a.ts" } } }, { most_recent_instance: { location: { path: "apps/other.ts" } } }];
  assert.equal(touchedAlertCount(alerts, ["apps/a.ts", "x.ts"]), 1);
  assert.deepEqual(reviewEvidence(alerts, ["x.ts"], "abc"), { reviewed: true, openAlerts: 0, reviewedSha: "abc" });
  assert.equal(reviewEvidence(alerts, ["apps/a.ts"], "abc").openAlerts, 1);
});
