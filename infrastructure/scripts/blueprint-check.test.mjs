import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkBlueprint } from "./blueprint-check.mjs";

function fixture({ status = "sample", view = "<PatientDemoChip />", layout = "<PatientAppBar /><PatientTabBar /><PatientSky />", reason } = {}) {
  const r = mkdtempSync(join(tmpdir(), "bp-"));
  for (const d of ["docs/blueprints/x", "apps/pwa/src/router", "apps/pwa/src/views", "apps/pwa/src/layouts"]) mkdirSync(join(r, d), { recursive: true });
  writeFileSync(join(r, "docs/blueprints/x/manifest.json"), JSON.stringify({ screens: [{ id: "a", route: "/p/a", status, reason }] }));
  writeFileSync(join(r, "apps/pwa/src/router/routes.ts"), `{ path: "/p/a", component: () => import("../views/PatientAView.vue") },`);
  writeFileSync(join(r, "apps/pwa/src/views/PatientAView.vue"), view);
  writeFileSync(join(r, "apps/pwa/src/layouts/PatientLayout.vue"), layout);
  return r;
}

test("@CORE-771 AC12 a complete blueprint passes", () => assert.deepEqual(checkBlueprint(fixture(), "x"), []));
test("todo screens are reported", () => assert.match(checkBlueprint(fixture({ status: "todo" }), "x")[0], /still todo/));
test("later without a reason is reported", () => assert.match(checkBlueprint(fixture({ status: "later" }), "x")[0], /no reason/));
test("sample screen without the Demo chip is reported", () => assert.match(checkBlueprint(fixture({ view: "<div/>" }), "x")[0], /PatientDemoChip/));
test("a layout without the shell is reported", () => assert.match(checkBlueprint(fixture({ layout: "<div/>" }), "x").join(), /shell contract/));
test("tiny fonts and unguarded animation are reported", () =>
  assert.equal(checkBlueprint(fixture({ view: "<PatientDemoChip /><style>a{font-size:10px;animation: x 1s}</style>" }), "x").length, 2));
