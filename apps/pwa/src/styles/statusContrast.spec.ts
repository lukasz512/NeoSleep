import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { contrastRatio, mixColors } from "@brand/themeColors";
import { lightNeutrals, lightStatusInk, darkStatusInk } from "@vuetify";

// CORE-550: alerts, toasts and status colors have to stand out in both themes.
const root = path.resolve(__dirname, "../../../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf-8");
const theme = read("apps/pwa/src/styles/theme.scss");
const toast = read("apps/pwa/src/components/AppNotifications.vue");
const alert = read("packages/ui/src/components/AppInlineAlert.vue");

const DARK_SURFACE = "#212121";
const STATUSES = ["warning", "success", "info", "error"] as const;
const FILLS = {
  light: { warning: "#FB8C00", success: "#4CAF50", info: "#2196F3", error: "#B00020" },
  dark: { warning: "#FB8C00", success: "#4CAF50", info: "#2196F3", error: "#CF6679" },
};
const THEMES = [
  { name: "light", surface: lightNeutrals.surface, ink: lightStatusInk, block: 0 },
  { name: "dark", surface: DARK_SURFACE, ink: darkStatusInk, block: 1 },
] as const;

const toastToken = (name: string, block: number) =>
  [...theme.matchAll(new RegExp(`--pwa-toast-${name}: (#[0-9A-Fa-f]{6});`, "g"))][block]![1]!;

function sources(dir: string): { file: string; text: string }[] {
  return readdirSync(path.join(root, dir), { recursive: true, encoding: "utf-8" })
    .filter((f) => /\.(vue|css|scss)$/.test(f))
    .map((f) => ({ file: `${dir}/${f}`, text: read(`${dir}/${f}`) }));
}
const all = ["apps/pwa/src", "packages/ui/src", "apps/web/src"].flatMap(sources);
const offenders = (re: RegExp) => all.filter((s) => re.test(s.text)).map((s) => s.file);

describe("CORE-550 readable alerts and status colors", () => {
  it.each(THEMES)("@CORE-550 AC1 the toast is inverted and readable in the $name theme", ({ surface, block }) => {
    const bg = toastToken("bg", block);
    expect(contrastRatio(bg, surface)).toBeGreaterThanOrEqual(10);
    for (const name of ["text", "text-secondary", ...STATUSES]) {
      expect(contrastRatio(toastToken(name, block), bg), name).toBeGreaterThanOrEqual(4.5);
    }
    expect(toast).toMatch(/background: var\(--pwa-toast-bg\)/);
    expect(toast, "no page text colour on the inverted card, hover included").not.toContain("var(--pwa-text)");
  });

  it.each(THEMES)("@CORE-550 AC2 the inline alert has a toned edge and a readable glyph ($name)", (t) => {
    for (const s of STATUSES) {
      const card = mixColors(t.surface, FILLS[t.name][s], 0.16);
      expect(contrastRatio(t.ink[`${s}-ink`], t.surface), `${s} edge`).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(t.ink[`${s}-ink`], card), `${s} title`).toBeGreaterThanOrEqual(4.5);
    }
    expect(alert).toMatch(/border: 1px solid rgb\(var\(--alert-ink\)\)/);
    expect(alert).toMatch(/border-inline-start-width: 5px/);
  });

  it.each(THEMES)("@CORE-550 AC3 status text is 4.5:1 on the card in the $name theme", (t) => {
    for (const s of STATUSES) {
      expect(contrastRatio(t.ink[`${s}-ink`], t.surface), s).toBeGreaterThanOrEqual(4.5);
      expect(theme).toContain(`.text-${s} { color: rgb(var(--v-theme-${s}-ink)) !important; }`);
    }
    expect(offenders(/(?<![-\w])color:\s*rgb\(var\(--v-theme-(warning|success|info|error)\)\)/)).toEqual([]);
  });

  it("@CORE-550 AC4 no informative text or icon is faded under 0.5", () => {
    // Disabled controls are exempt (WCAG 1.4.3).
    const faded = /(?<![-\w])color: rgba\(var\(--v-theme-on-surface\), 0\.[0-4]\d*\)(?! !important)/;
    expect(offenders(faded)).toEqual([]);
  });

  it("@CORE-550 AC5 nothing is set smaller than 12px", () => {
    expect(offenders(/font-size:\s*(0\.([0-6]\d*|7[0-4]\d*)rem|([0-9]|1[01])(\.\d+)?px)/)).toEqual([]);
  });

  it("@CORE-550 AC6 cards are outlined against the page in both themes", () => {
    expect(theme).toContain("--pwa-list-row-outline: rgba(14, 22, 21, 0.2);");
    expect(theme).toContain("--pwa-list-row-outline: rgba(142, 214, 206, 0.22);");
    expect(theme).toContain("--pwa-sheet-edge: rgb(14 22 21 / 0.2);");
  });
});
