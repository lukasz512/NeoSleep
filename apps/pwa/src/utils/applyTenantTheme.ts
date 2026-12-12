import type { ThemeInstance } from "vuetify";
import { resolveTheme, type TenantTheme } from "@brand/themeColors";

/**
 * Paints the admin's tenant theme (CORE-449): Vuetify's primary/secondary for both
 * modes plus the app's own CSS variables. `null` puts back what the app shipped with.
 */

const STYLE_ID = "tenant-theme";
const COLOR_KEYS = ["primary", "on-primary", "primary-darken-1", "secondary", "on-secondary"] as const;
type ColorKey = (typeof COLOR_KEYS)[number];
type Snapshot = Record<"light" | "dark", Partial<Record<ColorKey, string | undefined>>>;

let original: Snapshot | null = null;

export function applyTenantTheme(vuetifyTheme: ThemeInstance, theme: TenantTheme | null, doc: Document = document): void {
  const themes = vuetifyTheme.themes.value;
  const names = { light: "light", dark: "dark" } as const;
  if (!original) {
    original = { light: {}, dark: {} };
    for (const mode of ["light", "dark"] as const) {
      for (const key of COLOR_KEYS) {
        const value = themes[names[mode]]?.colors[key];
        original[mode][key] = value === undefined ? undefined : String(value);
      }
    }
  }
  const resolved = theme ? resolveTheme(theme) : null;
  for (const mode of ["light", "dark"] as const) {
    const target = themes[names[mode]]?.colors;
    if (!target) continue;
    const next: Record<ColorKey, string | undefined> = resolved
      ? {
          primary: resolved[mode].primary,
          "on-primary": resolved[mode].onPrimary,
          "primary-darken-1": resolved[mode].primaryDarken,
          secondary: resolved[mode].secondary,
          "on-secondary": resolved[mode].onSecondary,
        }
      : { ...original[mode] } as Record<ColorKey, string | undefined>;
    for (const key of COLOR_KEYS) {
      if (next[key] === undefined) delete target[key];
      else target[key] = next[key];
    }
  }
  paintCssVariables(resolved && theme ? { resolved, radius: theme.radius } : null, doc);
}

function paintCssVariables(
  input: { resolved: ReturnType<typeof resolveTheme>; radius: number } | null,
  doc: Document,
): void {
  let el = doc.getElementById(STYLE_ID);
  if (!input) {
    el?.remove();
    return;
  }
  if (!el) {
    el = doc.createElement("style");
    el.id = STYLE_ID;
    doc.head.appendChild(el);
  }
  const { resolved, radius } = input;
  const block = (s: typeof resolved.light) =>
    `--pwa-primary:${s.primary} !important;--pwa-primary-hover:${s.primaryDarken} !important;--pwa-secondary:${s.secondary} !important;`;
  el.textContent =
    // html:root outranks the app's [data-theme] blocks; !important beats the inline vars applyToDom sets from primary_color.
    `html:root{${block(resolved.light)}--pwa-radius:${radius}px !important;}` +
    `html:root[data-theme="dark"]{${block(resolved.dark)}}`;
}
