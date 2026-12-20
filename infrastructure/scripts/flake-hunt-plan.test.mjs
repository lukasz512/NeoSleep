// node --test — flake-hunt-plan.mjs (CORE-58, CORE-450).
import { test } from "node:test";
import assert from "node:assert/strict";
import { huntPlan } from "./flake-hunt-plan.mjs";

const leg = (p) => ({ specs: p.specs, repeat: p.repeat, browsers: p.browsers, repeat2: p.repeat2, browsers2: p.browsers2 });

test("nightly (not Sunday): the whole suite on WebKit, 3 times", () => {
  assert.deepEqual(leg(huntPlan({ event: "schedule", dayOfWeek: 3 })), { specs: "", repeat: 3, browsers: "webkit", repeat2: 0, browsers2: "" });
});

test("@CORE-450 AC5 Sunday: the deep audit, 20 times on all three engines", () => {
  const p = huntPlan({ event: "schedule", dayOfWeek: 0 });
  assert.deepEqual(leg(p), { specs: "", repeat: 20, browsers: "chromium firefox webkit", repeat2: 0, browsers2: "" });
  assert.equal(p.skip, false);
});

test("@CORE-450 AC1 a plain push to a work branch starts no hunt", () => {
  assert.equal(huntPlan({ event: "push", changed: ["apps/pwa/e2e/auth.spec.ts"] }).skip, true);
});

test("@CORE-450 AC1 a pull request labelled something other than ready starts no hunt", () => {
  assert.equal(huntPlan({ event: "pull_request", label: "wip", changed: ["apps/pwa/e2e/auth.spec.ts"] }).skip, true);
});

test("@CORE-450 AC2 ready label: changed specs only, 10× WebKit then 3× chromium and firefox", () => {
  const changed = ["apps/pwa/e2e/auth.spec.ts", "apps/pwa/e2e/support/settle.ts", "apps/pwa/e2e/dialog-leave.spec.ts"];
  const p = huntPlan({ event: "pull_request", label: "ready", changed });
  assert.equal(p.skip, false);
  assert.deepEqual(leg(p), { specs: "e2e/auth.spec.ts e2e/dialog-leave.spec.ts", repeat: 10, browsers: "webkit", repeat2: 3, browsers2: "chromium firefox" });
});

test("@CORE-450 AC1 the session's pnpm hunt (dispatch with ready) plans the same as the label", () => {
  const changed = ["apps/pwa/e2e/auth.spec.ts"];
  assert.deepEqual(huntPlan({ event: "workflow_dispatch", ready: true, changed }), huntPlan({ event: "pull_request", label: "ready", changed }));
});

test("ready run without a changed spec (config, helper or workflow): the whole suite", () => {
  assert.equal(huntPlan({ event: "pull_request", label: "ready", changed: ["apps/pwa/playwright.config.ts"] }).specs, "");
});

test("manual run: the inputs win, empty inputs fall back to the whole suite 20 times on WebKit", () => {
  assert.deepEqual(leg(huntPlan({ event: "workflow_dispatch", inputs: { specs: "e2e/auth.spec.ts", repeat: "5", browsers: "webkit firefox" } })), {
    specs: "e2e/auth.spec.ts",
    repeat: 5,
    browsers: "webkit firefox",
    repeat2: 0,
    browsers2: "",
  });
  assert.deepEqual(leg(huntPlan({ event: "workflow_dispatch", inputs: { specs: "", repeat: "", browsers: "" } })), {
    specs: "",
    repeat: 20,
    browsers: "webkit",
    repeat2: 0,
    browsers2: "",
  });
});

test("manual inputs that are not spec paths, a sane count or known engines are refused", () => {
  assert.throws(() => huntPlan({ event: "workflow_dispatch", inputs: { specs: "e2e/a.spec.ts; rm -rf ." } }), /specs/);
  assert.throws(() => huntPlan({ event: "workflow_dispatch", inputs: { repeat: "500" } }), /repeat/);
  assert.throws(() => huntPlan({ event: "workflow_dispatch", inputs: { browsers: "safari" } }), /browsers/);
});

test("@CORE-553 AC3 @CORE-554 AC3 a quiet night (no new commit on dev) hunts nothing, except the Sunday audit", () => {
  assert.equal(huntPlan({ event: "schedule", dayOfWeek: 3, devChanged: false }).skip, true);
  assert.equal(huntPlan({ event: "schedule", dayOfWeek: 3, devChanged: true }).skip, false);
  assert.equal(huntPlan({ event: "schedule", dayOfWeek: 0, devChanged: false }).skip, false);
});

test("@CORE-553 AC3 @CORE-554 AC3 the newer runner image is measured on Sundays and manual runs only", () => {
  assert.deepEqual(huntPlan({ event: "schedule", dayOfWeek: 3 }).images, ["ubuntu-24.04"]);
  assert.deepEqual(huntPlan({ event: "schedule", dayOfWeek: 0 }).images, ["ubuntu-24.04", "ubuntu-latest"]);
  assert.deepEqual(huntPlan({ event: "workflow_dispatch", inputs: {} }).images, ["ubuntu-24.04", "ubuntu-latest"]);
  assert.deepEqual(huntPlan({ event: "pull_request", label: "ready", changed: [] }).images, ["ubuntu-24.04"]);
});
