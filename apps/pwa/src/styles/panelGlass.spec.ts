import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

// CORE-592: every bordered, rounded panel takes the shared glass (class `pwa-glass-panel`), not a solid
// `background: rgb(var(--v-theme-surface))`. A new panel with its own solid surface fails here.

const SRC = path.resolve(__dirname, "..");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return name === "node_modules" ? [] : files(full);
    return /\.(vue|css)$/.test(name) ? [full] : [];
  });
}

/** Small controls and decorations that are not panels: pills, dots, avatars, steppers, tiles under 12px radius. */
const NOT_A_PANEL = [
  ".q-cards__letter",
  ".q-cards__answer",
  ".patient-orthoapnea-panel__dot",
  ".entity-history-panel__stop-dot",
  ".form-spine__link--active",
  ".work-card",
  ".issue-counters__tile",
  ".next-visit__tile",
];

function solidPanels(source: string): string[] {
  const out: string[] = [];
  for (const m of source.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const [, selector, body] = m;
    const solid = /background(-color)?:\s*rgb\(var\(--v-theme-surface\)\)\s*;/.test(body);
    const panel = /border(-radius)?:/.test(body) && /border:\s*1px solid/.test(body) && /border-radius:\s*(var\(--pwa-radius\)|(1[2-9]|[2-9]\d)px)/.test(body);
    if (solid && panel && !NOT_A_PANEL.some((n) => selector.includes(n))) out.push(selector.trim());
  }
  return out;
}

describe("@CORE-592 AC1 panels use the shared glass", () => {
  it("no bordered rounded panel paints a solid surface", () => {
    const found = files(SRC)
      .filter((f) => !f.endsWith(".spec.ts"))
      .flatMap((f) => solidPanels(readFileSync(f, "utf-8")).map((s) => `${path.relative(SRC, f)}: ${s}`));
    expect(found).toEqual([]);
  });

  it("@CORE-592 AC1 the shared class carries blur, edge and rim like the cards", () => {
    const css = readFileSync(path.join(SRC, "styles/theme.scss"), "utf-8");
    const rule = css.slice(css.indexOf(".pwa-glass-panel:not("));
    const body = rule.slice(0, rule.indexOf("}"));
    for (const t of ["--glass-surface", "--glass-blur", "--glass-edge", "--glass-rim", "--glass-shadow"]) expect(body).toContain(t);
  });

  it.each([
    "components/AppStatusRow.vue",
    "components/PageSection.vue",
    "components/DeviceOrderReconciliationCard.vue",
    "components/dashboard/LabOrderSyncCard.vue",
    "components/dashboard/LabOrdersSwitchCard.vue",
    "components/dashboard/DeviceOrderCommentsCard.vue",
  ])("@CORE-592 AC1 %s is a glass panel", (file) => {
    expect(readFileSync(path.join(SRC, file), "utf-8")).toContain("pwa-glass-panel");
  });
});

describe("@CORE-592 AC3 panels stay on the contrast-checked glass", () => {
  it("@CORE-592 AC3 the shared class paints only the tokens glassTokens.spec checks, no literal colours", () => {
    const css = readFileSync(path.join(SRC, "styles/theme.scss"), "utf-8");
    const rule = css.slice(css.indexOf(".pwa-glass-panel:not("));
    const background = rule.slice(0, rule.indexOf("}")).match(/background:[^;]*;/)?.[0] ?? "";
    expect(background).toContain("var(--glass-surface)");
    expect(background).not.toMatch(/rgba?\(|#[0-9a-f]{3,8}/i);
  });
});
