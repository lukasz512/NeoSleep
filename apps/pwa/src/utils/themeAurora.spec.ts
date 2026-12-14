import { describe, it, expect, beforeEach } from "vitest";
import { ref } from "vue";
import type { ThemeInstance } from "vuetify";
import { DEFAULT_THEME, THEME_PRESETS, MIN_CONTRAST, contrastRatio, resolveTheme, themeCss, buttonRadius, auroraBackground } from "@brand/themeColors";
import { applyTenantTheme } from "./applyTenantTheme";

const AURORA = { ...DEFAULT_THEME, primary: "#6d4de0", secondary: "#ff6fb1", look: "aurora" as const, radius: 20, preset: "aurora" };

function fakeVuetifyTheme(): ThemeInstance {
  const themes = ref({
    light: { colors: { primary: "#0B6B62" } },
    dark: { colors: { primary: "#17b5a5" } },
  });
  return { themes } as unknown as ThemeInstance;
}

describe("theme studio v2 (CORE-509)", () => {
  beforeEach(() => {
    document.getElementById("tenant-theme")?.remove();
    delete document.documentElement.dataset.look;
    delete document.documentElement.dataset.tenantTheme;
  });

  it("@CORE-509 AC1 the aurora look sets a glowing backdrop in dark mode and the plain look sets none", () => {
    const css = themeCss(AURORA);
    expect(css).toContain("--pwa-aurora:radial-gradient");
    expect(themeCss({ ...AURORA, look: "plain" })).not.toContain("--pwa-aurora");
  });

  it("@CORE-509 AC1 applying an aurora theme marks the page so the backdrop rule applies, and null removes the marks", () => {
    const vt = fakeVuetifyTheme();
    applyTenantTheme(vt, AURORA);
    expect(document.documentElement.dataset.look).toBe("aurora");
    expect(document.documentElement.dataset.tenantTheme).toBe("custom");
    applyTenantTheme(vt, null);
    expect(document.documentElement.dataset.look).toBeUndefined();
    expect(document.documentElement.dataset.tenantTheme).toBeUndefined();
  });

  it("@CORE-509 AC2 the light variant has a pale backdrop and a secondary that reads as text on white", () => {
    expect(auroraBackground("#6d4de0", "#ff6fb1", 100, "light")).toContain("#f5f3ff");
    expect(auroraBackground("#6d4de0", "#ff6fb1", 100, "dark")).toContain("#0a0f24");
    for (const p of THEME_PRESETS) {
      const r = resolveTheme({ ...DEFAULT_THEME, primary: p.primary, secondary: p.secondary });
      expect(contrastRatio(r.light.secondaryText, "#ffffff"), p.key).toBeGreaterThanOrEqual(MIN_CONTRAST);
      expect(contrastRatio(r.dark.secondaryText, "#1e1e1e"), p.key).toBeGreaterThanOrEqual(MIN_CONTRAST);
    }
  });

  it("@CORE-509 AC3 the secondary and the text color on it are published as CSS variables for avatars, links and bars", () => {
    const css = themeCss(AURORA);
    expect(css).toContain("--pwa-secondary:#ff6fb1 !important");
    expect(css).toMatch(/--pwa-on-secondary:#(000000|ffffff) !important/);
    expect(css).toContain("--pwa-secondary-text:");
  });

  it("@CORE-509 AC4 roundness drives the sheet, inputs and modals; buttons stay pills from the default up and square with it", () => {
    const round = themeCss({ ...AURORA, radius: 24 });
    const square = themeCss({ ...AURORA, radius: 0 });
    expect(round).toContain("--pwa-radius:24px");
    expect(round).toContain("--pwa-sheet-radius:32px");
    expect(square).toContain("--pwa-radius:0px");
    expect(square).toContain("--pwa-sheet-radius:0px");
    expect(buttonRadius(12)).toBe("9999px");
    expect(buttonRadius(24)).toBe("9999px");
    expect(buttonRadius(0)).toBe("0px");
    expect(buttonRadius(8)).toBe("12px");
  });

  it("@CORE-509 AC5 a lower intensity weakens the aurora glow", () => {
    const strong = auroraBackground("#6d4de0", "#ff6fb1", 100, "dark");
    const weak = auroraBackground("#6d4de0", "#ff6fb1", 40, "dark");
    const first = (s: string) => Number(/#6d4de0 (\d+)%/.exec(s)?.[1]);
    expect(first(strong)).toBeGreaterThan(first(weak));
  });

  it("@CORE-509 AC6 the aurora presets carry their own shape and look, the old presets stay plain", () => {
    const aurora = THEME_PRESETS.find((p) => p.key === "aurora");
    expect(aurora?.look).toBe("aurora");
    expect(aurora?.radius).toBe(20);
    expect(THEME_PRESETS.filter((p) => p.look === "plain").length).toBeGreaterThanOrEqual(6);
  });
});
