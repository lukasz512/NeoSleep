import { describe, it, expect, beforeEach } from "vitest";
import { ref } from "vue";
import type { ThemeInstance } from "vuetify";
import { applyTenantTheme } from "./applyTenantTheme";
import { DEFAULT_THEME } from "@brand/themeColors";

function fakeVuetifyTheme(): ThemeInstance {
  const themes = ref({
    light: { colors: { primary: "#0B6B62", "primary-darken-1": "#08534C" } },
    dark: { colors: { primary: "#17b5a5", "primary-darken-1": "#0f9284" } },
  });
  return { themes } as unknown as ThemeInstance;
}

describe("applyTenantTheme (CORE-449)", () => {
  beforeEach(() => {
    document.getElementById("tenant-theme")?.remove();
  });

  it("@CORE-449 AC1 paints Vuetify's primary and secondary and the CSS variables from a saved theme", () => {
    const theme = fakeVuetifyTheme();
    applyTenantTheme(theme, { ...DEFAULT_THEME, primary: "#1d5fa8", secondary: "#e08a1e", radius: 4, intensity: 100, preset: "ocean" });
    const light = theme.themes.value.light!.colors;
    expect(light.primary).toBe("#1d5fa8");
    expect(light.secondary).toBe("#e08a1e");
    const css = document.getElementById("tenant-theme")?.textContent ?? "";
    expect(css).toContain("html:root{--pwa-primary:#1d5fa8 !important");
    expect(css).toContain("--pwa-radius:4px !important");
    expect(css).toContain(':root[data-theme="dark"]');
  });

  it("@CORE-449 AC2 null puts back the colors the app shipped with and removes the overrides", () => {
    const theme = fakeVuetifyTheme();
    applyTenantTheme(theme, { ...DEFAULT_THEME, primary: "#7a3e9d", preset: "plum" });
    applyTenantTheme(theme, null);
    expect(theme.themes.value.light!.colors.primary).toBe("#0B6B62");
    expect(theme.themes.value.dark!.colors.primary).toBe("#17b5a5");
    expect(document.getElementById("tenant-theme")).toBeNull();
  });
});
