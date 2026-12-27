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
    const rule = css.match(/\.v-menu:not\([^)]*\) > \.v-overlay__content:has\(> \.v-list, > \.v-card\),\n\.v-card\.v-card--variant-elevated:not\([^{]*\) \{[^}]*\}/);
    expect(rule, "card + menu glass rule").not.toBeNull();
    for (const t of ["glass-surface", "glass-blur", "glass-sheen", "glass-rim"]) expect(rule![0]).toContain(`var(--${t})`);
  });

  it("@CORE-412 AC4 keeps the toast off the glass: CORE-550 made it a solid inverted card", () => {
    const toast = readFileSync(path.resolve(__dirname, "../components/AppNotifications.vue"), "utf-8");
    expect(toast).toMatch(/background: var\(--pwa-toast-bg\)/);
    expect(toast).not.toMatch(/var\(--glass-/);
  });

  it("@CORE-412 AC5 puts the dialog cards on the glass material", () => {
    const rule = css.slice(css.indexOf(":is(.pwa-form-dialog__card, .pwa-confirm-dialog__card) {"));
    const body = rule.slice(0, rule.indexOf("}"));
    expect(body).toMatch(/var\(--glass-dialog-surface\)/);
    expect(body).toMatch(/backdrop-filter:\s*var\(--glass-blur\)/);
    expect(body).toMatch(/var\(--glass-rim\)/);
  });

  it("@CORE-428 AC3 the edit dialog stays light: at least 82% surface in light and dark", () => {
    for (const body of [light, dark]) {
      const alpha = Number(token(body, "glass-dialog-surface").match(/(\d+)%, transparent/)![1]);
      expect(alpha).toBeGreaterThanOrEqual(82);
    }
  });

  it("@NEO-311 AC1 the page header has no backdrop-filter of its own (it painted a band over the sheet)", () => {
    const layout = readFileSync(path.resolve(__dirname, "../layouts/AppLayout.vue"), "utf-8");
    const header = layout.match(/\.layout-main__inner > \.layout-page-header \{[^}]*\}/)?.[0] ?? "";
    expect(header).not.toMatch(/backdrop-filter/);
  });

  it("@NEO-311 AC2 transparency 0 is fully solid and the washes sit inside the sheet, not on the desk", () => {
    for (const t of [light, dark]) expect(token(t, "glass-alpha-max")).toBe("100");
    const theme = readFileSync(path.resolve(__dirname, "theme.scss"), "utf8");
    expect(theme.match(/\.v-application\.layout-root \{[^}]*\}/)?.[0]).not.toMatch(/glass-backdrop/);
    const layout = readFileSync(path.resolve(__dirname, "../layouts/AppLayout.vue"), "utf8");
    expect(layout).toMatch(/\.layout-main__inner::before \{[^}]*var\(--glass-backdrop\)[^}]*opacity: var\(--glass-t\)/);
  });

  it("@CORE-432 AC1 the backdrop has no hard-edged discs, only soft washes that fade to transparent", () => {
    for (const t of [light, dark]) {
      const v = token(t, "glass-backdrop");
      expect(v).not.toMatch(/\bcircle\b/);
      expect(v).not.toMatch(/\d+px\b/);
      expect(v).toMatch(/transparent 6\d%/);
    }
  });

  it("@CORE-432 AC2 the main content sheet is glass (surface, blur, rim), also while a page change is in flight", () => {
    const layout = readFileSync(path.resolve(__dirname, "../layouts/AppLayout.vue"), "utf8");
    const sheet = layout.match(/\.layout-main__inner\s*\{[^}]*\}/)?.[0] ?? "";
    expect(sheet).toMatch(/var\(--glass-surface\)/);
    // CORE-718: the blur sits on the sheet's ::before so the sheet is not a backdrop root.
    expect(layout).toMatch(/\.layout-main__inner::before\s*\{[^}]*backdrop-filter:\s*var\(--glass-blur\)/);
    const vt = readFileSync(path.resolve(__dirname, "page-transitions.css"), "utf8");
    expect(vt).toMatch(/::view-transition-group\(pwa-page\)\s*\{[^}]*var\(--glass-surface\)/);
  });

  it("@CORE-420 AC2 keeps the sheen a light diagonal fade (the rim moved to corner light in CORE-456)", () => {
    expect(token(light, "glass-sheen")).toContain("rgb(255 255 255 / 0) 40%");
  });

  it("@CORE-456 AC1 the sheet shadow stays inside the 12px desk margin and never reaches upward", () => {
    for (const t of [light, dark]) {
      const m = token(t, "glass-sheet-shadow").match(/^0 (\d+)px (\d+)px -(\d+)px/);
      expect(m).not.toBeNull();
      const [y, blur, spread] = [Number(m![1]), Number(m![2]), Number(m![3])];
      expect(y + blur - spread).toBeLessThanOrEqual(12);
      expect(blur - y - spread).toBeLessThanOrEqual(0);
    }
    const layout = readFileSync(path.resolve(__dirname, "../layouts/AppLayout.vue"), "utf8");
    expect(layout.match(/\.layout-main__inner\s*\{[^}]*\}/)?.[0]).toMatch(/var\(--glass-sheet-shadow\)/);
  });

  it("@CORE-456 AC2 every backdrop wash is at most 10% strong", () => {
    for (const t of [light, dark]) {
      const alphas = [...token(t, "glass-backdrop").matchAll(/rgb\([^)]*\/\s*([\d.]+)\)/g)].map((m) => Number(m[1]));
      expect(alphas.length).toBe(3);
      for (const a of alphas) expect(a).toBeLessThanOrEqual(0.1);
    }
  });

  it("@CORE-456 AC3 the rim is corner light (lit top-left, soft bottom-right), shared by sheet, cards and popovers", () => {
    for (const t of [light, dark]) {
      expect(token(t, "glass-corner-light")).toMatch(/^inset 1\.5px 1\.5px/);
      expect(token(t, "glass-rim")).toContain("var(--glass-corner-light)");
      expect(token(t, "glass-sheet-rim")).toContain("var(--glass-corner-light)");
    }
  });

  it("@CORE-456 AC4 table header is glass and th/td rules draw in on load (reduced motion off)", () => {
    const list = readFileSync(path.resolve(__dirname, "../components/AppEntityList.css"), "utf8");
    expect(list).toMatch(/thead > tr > th\)\s*\{[^}]*backdrop-filter:\s*var\(--glass-blur\)/);
    expect(list).toMatch(/@keyframes app-entity-list-rule-draw/);
    expect(list).toMatch(/prefers-reduced-motion: reduce\)[^}]*\{[^}]*animation:\s*none/);
  });
});
