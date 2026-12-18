import { describe, it, expect } from "vitest";
import {
  THEME_PRESETS,
  DEFAULT_THEME,
  MIN_CONTRAST,
  contrastRatio,
  onColor,
  resolveTheme,
  primaryProblem,
  darkSurfaceVariant,
  applyIntensity,
} from "@brand/themeColors";

describe("theme colors (CORE-449)", () => {
  it("@CORE-449 AC5 text on primary and secondary is readable for every preset in light and dark", () => {
    for (const preset of THEME_PRESETS) {
      const r = resolveTheme({ ...DEFAULT_THEME, primary: preset.primary, secondary: preset.secondary });
      for (const mode of [r.light, r.dark]) {
        expect(contrastRatio(mode.primary, mode.onPrimary), preset.key).toBeGreaterThanOrEqual(MIN_CONTRAST);
        expect(contrastRatio(mode.secondary, mode.onSecondary), preset.key).toBeGreaterThanOrEqual(MIN_CONTRAST);
      }
    }
  });

  it("@CORE-449 AC5 any color gets a readable text color, even mid-tones and at low intensity", () => {
    const samples = ["#808080", "#ff0000", "#00ff00", "#ffff00", "#777777", "#0000ff", "#123456"];
    for (const c of samples) {
      expect(contrastRatio(c, onColor(c)), c).toBeGreaterThanOrEqual(MIN_CONTRAST);
      const dull = applyIntensity(c, 40);
      expect(contrastRatio(dull, onColor(dull)), `${c} at 40%`).toBeGreaterThanOrEqual(MIN_CONTRAST);
    }
  });

  it("@CORE-449 AC5 the dark-mode primary is lightened until it reads on a dark surface", () => {
    const dark = darkSurfaceVariant("#0b6b62");
    expect(contrastRatio(dark, "#1e1e1e")).toBeGreaterThanOrEqual(MIN_CONTRAST);
  });

  it("@CORE-449 AC4 a primary too light for white, or not a hex color, is a problem; the presets are not", () => {
    expect(primaryProblem("#f5f5f5")).toBe("too-light");
    expect(primaryProblem("blue")).toBe("invalid");
    for (const preset of THEME_PRESETS) expect(primaryProblem(preset.primary), preset.key).toBeNull();
  });

  it("@CORE-449 AC2 the default theme is the NeoSleep teal", () => {
    expect(DEFAULT_THEME.primary.toLowerCase()).toBe("#0b6b62");
    expect(THEME_PRESETS[0]?.key).toBe("neosleep");
  });
});
