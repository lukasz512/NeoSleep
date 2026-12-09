import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

// CORE-119 liquid glass: the surface got more transparent, so the labels on it
// must still pass WCAG AA (4.5:1). jsdom can't composite a backdrop, so the
// check is done on the token values themselves: the surface's opacity mixed
// over a reference backdrop, against the label colour. The blur is ignored
// (it only averages the backdrop, which the reference tones already are).

const css = readFileSync(path.resolve(__dirname, "theme.scss"), "utf-8");

function block(selector: string): string {
  const start = css.indexOf(`${selector} {\n  --glass-surface`);
  expect(start, `${selector} glass block`).toBeGreaterThan(-1);
  return css.slice(start, css.indexOf("}", start));
}

function token(body: string, name: string): string {
  const m = body.match(new RegExp(`--${name}:\\s*([^;]+);`));
  expect(m, `--${name}`).not.toBeNull();
  return m![1].trim();
}

const channel = (c: number) => {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const luminance = (rgb: number[]) => 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const contrast = (a: number[], b: number[]) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const over = (top: number[], alpha: number, bottom: number[]) => top.map((c, i) => c * alpha + bottom[i] * (1 - alpha));
// CORE-412: the surface alpha is computed from --glass-t; the most transparent
// setting (t = 1) lands on --glass-alpha-min, the floor every AA check uses.
const floorAlpha = (body: string) => Number(token(body, "glass-alpha-min")) / 100;

// Vuetify's default surfaces; the glass mixes from rgb(var(--v-theme-surface)).
const SURFACE = { light: [255, 255, 255], dark: [33, 33, 33] };
// Reference backdrops: the white page, a mid-grey blurred photo, a light photo.
const BACKDROPS = { page: [255, 255, 255], photo: [128, 128, 128], lightPhoto: [220, 220, 220] };

describe("glass tokens (CORE-119 liquid glass, CORE-412 Tahoe)", () => {
  const light = block(":root");
  const dark = block('[data-theme="dark"]');

  it("keeps the floor under 82% and blurs at least 24px", () => {
    expect(floorAlpha(light)).toBeLessThan(0.82);
    expect(Number(token(light, "glass-blur").match(/blur\((\d+)px\)/)![1])).toBeGreaterThanOrEqual(24);
  });

  it.each(Object.entries(BACKDROPS))("@CORE-412 AC3 light labels stay AA at max transparency over the %s", (_, backdrop) => {
    const bg = over(SURFACE.light, floorAlpha(light), backdrop);
    expect(contrast(hex(token(light, "glass-ink")), bg)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(Object.entries(BACKDROPS))("@CORE-412 AC3 dark labels stay AA at max transparency over the %s", (_, backdrop) => {
    const bg = over(SURFACE.dark, floorAlpha(dark), backdrop);
    expect(contrast(hex(token(dark, "glass-ink")), bg)).toBeGreaterThanOrEqual(4.5);
  });

  it("dark mirrors the light recipe (rim + sheen redefined)", () => {
    for (const name of ["glass-edge", "glass-rim", "glass-sheen", "glass-ink"]) {
      expect(token(light, name)).toBeTruthy();
      expect(token(dark, name)).toBeTruthy();
    }
  });

  it("puts the bottom nav labels on the glass ink", () => {
    expect(css).toMatch(/--mobile-bottom-nav-item-color:\s*var\(--glass-ink/);
  });

  it("@CORE-358 AC1 keeps the bottom nav surface mostly opaque so list text cannot show through", () => {
    for (const body of [light, dark]) {
      const alpha = Number(token(body, "mobile-bottom-nav-surface").match(/(\d+)%/)![1]) / 100;
      expect(alpha).toBeGreaterThanOrEqual(0.9);
    }
  });

  // The bug behind the "milky" bar: a view-transition-name makes its element a
  // backdrop root, so the glass inside blurred only its own empty box.
  it("names the chrome for view transitions only while a page change runs", () => {
    const transitions = readFileSync(path.resolve(__dirname, "page-transitions.css"), "utf-8");
    for (const chrome of ["app-shell__bottom-nav", "app-shell__bar"]) {
      const rules = [...transitions.matchAll(new RegExp(`([^{}]*)\\.${chrome}\\s*\\{[^}]*view-transition-name`, "g"))];
      expect(rules.length, chrome).toBeGreaterThan(0);
      for (const [, selector] of rules) expect(selector.trim(), chrome).toMatch(/html\[data-page-transition\]\s*$/);
    }
  });

  it("@CORE-412 AC2 derives the surface alpha from --glass-t and keeps it the first token", () => {
    for (const body of [light, dark]) {
      expect(token(body, "glass-surface")).toMatch(/var\(--glass-t\)/);
    }
    expect(token(light, "glass-t")).toBe("0.6");
  });

  it("@CORE-412 AC2 puts cards and context menus on the same glass tokens as dialogs", () => {
    const rule = css.match(/\.v-menu:not\([^)]*\) > \.v-overlay__content > :is\(\.v-list, \.v-card\),\n\.v-card\.v-card--variant-elevated:not\([^{]*\) \{[^}]*\}/);
    expect(rule, "card + menu glass rule").not.toBeNull();
    for (const t of ["glass-surface", "glass-blur", "glass-sheen", "glass-rim"]) expect(rule![0]).toContain(`var(--${t})`);
  });

  it("@CORE-412 AC4 puts the toast on the glass material", () => {
    expect(css.match(/--pwa-toast-bg:\s*var\(--glass-surface\)/g)).toHaveLength(2);
    const toast = readFileSync(path.resolve(__dirname, "../components/AppNotifications.vue"), "utf-8");
    expect(toast).toMatch(/backdrop-filter:\s*var\(--glass-blur\)/);
    expect(toast).toMatch(/var\(--glass-rim\)/);
    expect(toast).toMatch(/var\(--glass-sheen\)/);
  });

  it("@CORE-412 AC5 puts the dialog cards on the glass material", () => {
    const rule = css.slice(css.indexOf(":is(.pwa-form-dialog__card, .pwa-confirm-dialog__card) {"));
    const body = rule.slice(0, rule.indexOf("}"));
    expect(body).toMatch(/var\(--glass-dialog-surface\)/);
    expect(body).toMatch(/backdrop-filter:\s*var\(--glass-blur\)/);
    expect(body).toMatch(/var\(--glass-rim\)/);
  });

  it("@CORE-428 AC1 no glow or orbs: the desk behind the app is one plain colour", () => {
    expect(css).not.toContain("--glass-backdrop");
    expect(css).toMatch(/\.v-application\.layout-root \{\s*background: rgb\(var\(--v-theme-background\)\) !important;\s*\}/);
  });

  it("@CORE-428 AC3 the edit dialog stays light: at least 82% surface in light and dark", () => {
    for (const body of [light, dark]) {
      const alpha = Number(token(body, "glass-dialog-surface").match(/(\d+)%, transparent/)![1]);
      expect(alpha).toBeGreaterThanOrEqual(82);
    }
  });

  it("@CORE-428 AC4 the content sheet is glass: specular edge ring, top highlight, hairline, deep shadow, in light and dark", () => {
    for (const body of [light, dark]) {
      expect(token(body, "glass-sheet-edge")).toMatch(/^linear-gradient\(160deg, rgb\(255 255 255 \/ [\d.]+\)/);
      expect(token(body, "glass-sheet-depth")).toMatch(/^inset 0 1px 0 rgb\(255 255 255/);
      expect(token(body, "glass-sheet-surface")).toBe("rgb(var(--v-theme-surface))");
    }
    const layout = readFileSync(path.resolve(__dirname, "../layouts/AppLayout.vue"), "utf-8");
    const sheet = layout.match(/\n\.layout-main__inner \{[^}]*\}/)![0];
    expect(sheet).toContain("box-shadow: var(--glass-sheet-depth)");
    expect(sheet).not.toMatch(/^\s*(-webkit-)?backdrop-filter:/m);
    expect(layout).toMatch(/\.layout-main__inner::before \{[^}]*background: var\(--glass-sheet-edge\)[^}]*mask:/);
  });

  it("@CORE-428 AC5 the page header frosts the content that scrolls under it", () => {
    const layout = readFileSync(path.resolve(__dirname, "../layouts/AppLayout.vue"), "utf-8");
    expect(layout).toMatch(/\.layout-main__inner > \.layout-page-header \{[^}]*backdrop-filter: blur\(20px\) saturate\(180%\)/);
  });

  it("@CORE-420 AC2 uses the approved demo's rim and sheen (a 1px top highlight, a 45% sheen), not a thick white frame", () => {
    expect(token(light, "glass-rim")).toBe("inset 0 1px 0 rgb(255 255 255 / 0.7), inset 0 0 0 1px rgb(255 255 255 / 0.25)");
    expect(token(light, "glass-sheen")).toContain("rgb(255 255 255 / 0) 45%");
  });
});
