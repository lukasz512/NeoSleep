import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/** CORE-771: the patient app must match its prototype blueprint, and every patient layout carries the shell. */
const root = resolve(__dirname, "../../../..");
const manifest = JSON.parse(readFileSync(resolve(root, "docs/blueprints/patient-app/manifest.json"), "utf8")) as {
  screens: { id: string; route: string; status: "built" | "sample" | "later" | "todo"; reason?: string }[];
};
const routes = readFileSync(resolve(root, "apps/pwa/src/router/routes.ts"), "utf8");

describe("patient blueprint (CORE-771)", () => {
  it("@CORE-771 AC6 every built or sample screen has a route", () => {
    for (const s of manifest.screens.filter((x) => x.status === "built" || x.status === "sample")) {
      expect(routes, `screen ${s.id} -> ${s.route}`).toContain(`path: "${s.route}"`);
    }
  });
  it("@CORE-771 AC6 nothing is left as todo and every parked screen has a reason", () => {
    expect(manifest.screens.filter((s) => s.status === "todo").map((s) => s.id)).toEqual([]);
    for (const s of manifest.screens.filter((x) => x.status === "later")) expect(s.reason, s.id).toBeTruthy();
  });
  it("@CORE-771 AC5 the patient layout carries the shell: app bar, tab bar, sky", () => {
    const layout = readFileSync(resolve(root, "apps/pwa/src/layouts/PatientLayout.vue"), "utf8");
    for (const part of ["PatientAppBar", "PatientTabBar", "PatientSky"]) expect(layout).toContain(`<${part}`);
  });
});
