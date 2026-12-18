import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MOTION } from "../../../../packages/ui/src/components/motionTokens";

/**
 * CORE-541: every floating surface moves the same way. The values live once, as --menu-* in
 * theme.scss (CSS) and mirrored in motionTokens.ts (JS dialog transitions).
 */
const repo = join(__dirname, "../../../..");
const read = (path: string) => readFileSync(join(repo, path), "utf-8");

function vueFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return vueFiles(full);
    return full.endsWith(".vue") ? [full] : [];
  });
}

const theme = read("apps/pwa/src/styles/theme.scss");
const token = (name: string) => theme.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1] ?? "";

const SURFACES = [
  "packages/vuetify/src/menu.css",
  "apps/pwa/src/components/AppNotifications.vue",
  "packages/ui/src/components/MobileNavDrawer.vue",
  "packages/ui/src/components/MobileNavPanel.vue",
  "apps/pwa/src/components/AppGlassPopover.vue",
];

/** A menu tag, either spelling, with quoted values skipped whole (they may contain ">"). */
const OWN_TRANSITION = /<(?:AppMenu|VMenu|app-menu|v-menu)\b(?:[^>"']|"[^"]*"|'[^']*')*?\s:?transition=/;

describe("one motion system", () => {
  it("@CORE-541 AC2 leaving is faster than entering", () => {
    expect(parseInt(token("--menu-dur-out"))).toBeLessThan(parseInt(token("--menu-dur-in")));
    expect(MOTION.durationOut).toBeLessThan(MOTION.durationIn);
  });

  it("@CORE-541 AC3 the JS dialog tokens mirror the CSS tokens", () => {
    expect(token("--menu-dur-in")).toBe(`${MOTION.durationIn * 1000}ms`);
    expect(token("--menu-dur-out")).toBe(`${MOTION.durationOut * 1000}ms`);
    expect(token("--menu-ease-out")).toBe(`cubic-bezier(${MOTION.easeOut.join(", ")})`);
  });

  it("@CORE-541 AC3 menus, toasts and the drawer use the tokens in every transition", () => {
    for (const path of SURFACES) {
      const source = read(path);
      for (const token of ["var(--menu-dur-in", "var(--menu-dur-out"]) {
        expect(source, path).toContain(token);
      }
    }
  });

  it("@CORE-541 AC4 menus and toasts have a reduce-motion variant", () => {
    for (const path of SURFACES.slice(0, 2)) {
      expect(read(path), path).toContain("prefers-reduced-motion: reduce");
    }
  });

  it("@CORE-541 AC5 the guard sees through \">\" in attributes and kebab-case tags", () => {
    expect(OWN_TRANSITION.test('<VMenu @update:model-value="v => open = v" transition="fade-transition">')).toBe(true);
    expect(OWN_TRANSITION.test('<v-menu :transition="x">')).toBe(true);
    expect(OWN_TRANSITION.test('<VMenu><VBtn transition="x" /></VMenu>')).toBe(false);
  });

  it("@CORE-541 AC5 no menu brings its own transition", () => {
    const offenders = [join(repo, "apps/pwa/src"), join(repo, "packages/ui/src")]
      .flatMap(vueFiles)
      .filter((file) => OWN_TRANSITION.test(readFileSync(file, "utf-8")));
    expect(offenders).toEqual([]);
  });
});
