// ci-scope — what the CI test job runs (CORE-152, decisions ci-tests-r1).
import { test } from "node:test";
import assert from "node:assert/strict";
import { scope } from "./ci-scope.mjs";

const work = (changed) => scope({ event: "push", branch: "worktree-core-1-x", changed });

test("D2: the promote PR runs nothing itself and mirrors the dev run", () => {
  const r = scope({ event: "pull_request", branch: "dev", headRef: "dev", changed: [] });
  assert.equal(r.mirror, true);
  assert.equal(r.runApp, false);
});

test("@CORE-553 AC4 @CORE-554 AC4 D1: Firefox only in the nightly/manual run; dev and prod pushes run Chromium + WebKit, every spec", () => {
  assert.equal(scope({ event: "schedule", branch: "dev", changed: [] }).browsers, "chromium firefox webkit");
  assert.equal(scope({ event: "workflow_dispatch", branch: "dev", changed: [] }).browsers, "chromium firefox webkit");
  for (const branch of ["dev", "prod"]) {
    const r = scope({ event: "push", branch, changed: ["apps/pwa/src/components/ChoiceChipsField.vue"] });
    assert.deepEqual([r.runApp, r.browsers, r.specs], [true, "chromium webkit", []]);
  }
  const renovate = scope({ event: "pull_request", branch: "renovate/vite", headRef: "renovate/vite", changed: [] });
  // CORE-554: a Renovate PR is checked on Chromium only; dev's push run after the merge adds WebKit.
  assert.deepEqual([renovate.runApp, renovate.mirror, renovate.browsers, renovate.specs], [true, false, "chromium", []]);
});

test("@CORE-553 AC2 @CORE-554 AC2 a work-branch PR from a fork runs for real, it has no push run here to copy", () => {
  const own = scope({ event: "pull_request", branch: "worktree-x", headRef: "worktree-x", changed: [] });
  assert.deepEqual([own.mirror, own.runApp], [true, false]);
  const fork = scope({ event: "pull_request", branch: "worktree-x", headRef: "worktree-x", fork: true, changed: [] });
  assert.deepEqual([fork.mirror, fork.runApp, fork.browsers], [false, true, "chromium webkit"]);
});

test("a docs/.claude-only push runs no app tests", () => {
  const r = work(["docs/x.md", ".claude/hooks/quality-gate.sh", "README.md", "apps/api/NOTES.md"]);
  assert.equal(r.runApp, false);
  assert.equal(work(["docs/x.md", "apps/api/src/commands/patient.ts"]).runApp, true);
});

test("D3: shared code runs every spec on Chromium", () => {
  for (const f of ["packages/ui/src/AppButton.vue", "apps/pwa/src/layouts/AppLayout.vue", "apps/pwa/src/assets/theme.scss", "pnpm-lock.yaml", ".github/workflows/ci.yml"]) {
    const r = work([f]);
    assert.deepEqual([r.runApp, r.browsers, r.specs], [true, "chromium", []], f);
  }
});

test("D3: a component change runs its related specs + auth, not the whole suite", () => {
  const r = work(["apps/pwa/src/components/ChoiceChipsField.vue"]);
  assert.equal(r.browsers, "chromium");
  assert.ok(r.specs.includes("apps/pwa/e2e/auth.spec.ts"));
  assert.ok(r.specs.some((s) => s.includes("form")), r.specs.join(" "));
  assert.ok(!r.specs.includes("apps/pwa/e2e/breadcrumbs.spec.ts"));
});

test("D3: a .ts change in the app (store/composable) also seeds related specs", () => {
  const r = work(["apps/pwa/src/utils/calendarLayout.ts"]);
  // NEO-256: the patient card's Citas uses calendarLayout too, so its spec is related.
  assert.deepEqual(r.specs, ["apps/pwa/e2e/auth.spec.ts", "apps/pwa/e2e/calendar.spec.ts", "apps/pwa/e2e/patient-details.spec.ts"]);
});

test("an API change adds the API-backed specs; an edited spec always runs", () => {
  const api = work(["apps/api/src/commands/patient.ts"]);
  assert.ok(api.specs.includes("apps/pwa/e2e/partner-document-dialog.spec.ts"));
  assert.ok(!api.specs.includes("apps/pwa/e2e/breadcrumbs.spec.ts"));
  assert.ok(work(["apps/pwa/e2e/calendar.spec.ts"]).specs.includes("apps/pwa/e2e/calendar.spec.ts"));
});

test("a work branch with no diff runs everything on Chromium", () => {
  const r = work([]);
  assert.deepEqual([r.runApp, r.browsers, r.specs], [true, "chromium", []]);
});

test("CORE-554: a work-branch PR copies the push run of its branch instead of re-running everything", () => {
  const r = scope({ event: "pull_request", branch: "worktree-core-1-x", headRef: "worktree-core-1-x", changed: [] });
  assert.deepEqual([r.runApp, r.mirror, r.mirrorBranch], [false, true, "worktree-core-1-x"]);
  assert.equal(scope({ event: "pull_request", branch: "dev", headRef: "dev", changed: [] }).mirrorBranch, "dev");
});

test("@CORE-763 AC1 a PR from an own branch with any name runs only the related specs on Chromium, not every spec on two engines", () => {
  const r = scope({
    event: "pull_request",
    branch: "core-670-owner-panel",
    headRef: "core-670-owner-panel",
    changed: ["apps/pwa/src/utils/calendarLayout.ts"],
  });
  assert.deepEqual([r.runApp, r.mirror, r.browsers], [true, false, "chromium"]);
  assert.ok(r.specs.includes("apps/pwa/e2e/calendar.spec.ts"), r.specs.join(" "));
  assert.ok(!r.specs.includes("apps/pwa/e2e/breadcrumbs.spec.ts"));
});

test("@CORE-763 AC1 an own-branch PR that only touches docs runs no app tests; shared code runs every spec on Chromium only", () => {
  const own = (changed) => scope({ event: "pull_request", branch: "core-1-x", headRef: "core-1-x", changed });
  assert.equal(own(["docs/a.md"]).runApp, false);
  const shared = own(["packages/ui/src/AppButton.vue"]);
  assert.deepEqual([shared.browsers, shared.specs], ["chromium", []]);
});

test("@CORE-763 AC1 a fork PR still runs for real on both engines", () => {
  const r = scope({ event: "pull_request", branch: "x", headRef: "x", fork: true, changed: ["apps/pwa/src/utils/calendarLayout.ts"] });
  assert.deepEqual([r.runApp, r.browsers, r.specs], [true, "chromium webkit", []]);
});

import { isOwnPr } from "./ci-scope.mjs";
test("@CORE-763 AC1 only an own branch into dev counts as an own-branch PR (not bots, forks, other bases, promotion)", () => {
  const pr = { event: "pull_request", headRef: "core-670-owner-panel" };
  assert.equal(isOwnPr(pr), true);
  assert.equal(isOwnPr({ ...pr, fork: true }), false);
  assert.equal(isOwnPr({ ...pr, base: "feature-x" }), false);
  assert.equal(isOwnPr({ ...pr, headRef: "dependabot/npm/x" }), false);
  assert.equal(isOwnPr({ ...pr, headRef: "dev" }), false);
  assert.equal(isOwnPr({ event: "push", headRef: "core-670-owner-panel" }), false);
});
