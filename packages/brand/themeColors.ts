/**
 * Tenant theme maths (CORE-449): contrast, readable text color, the shades the
 * app derives from the two colors an admin picks, and the ready-made presets.
 * Pure functions, shared by the PWA (live preview, applying) and tested there.
 */

export const DEFAULT_PRIMARY = "#0B6B62";
export const DEFAULT_SECONDARY = "#6B7A8F";
export const DEFAULT_RADIUS = 12;
export const DEFAULT_INTENSITY = 100;
export const MIN_CONTRAST = 4.5;
/** A primary lighter than this against white would vanish on cards (non-text UI minimum, WCAG 1.4.11). */
export const MIN_PRIMARY_ON_WHITE = 3;

export interface TenantTheme {
  primary: string;
  secondary: string;
  /** Corner radius of buttons and cards in px, 0 to 24. */
  radius: number;
  /** 40 to 100: how saturated the primary looks (100 = as picked). */
  intensity: number;
  /** Key of the preset the admin started from, for display only. */
  preset: string | null;
  /** "aurora" paints a glowing backdrop behind the glass content sheet; "plain" keeps the app's own (CORE-509). */
  look: ThemeLook;
}

export type ThemeLook = "plain" | "aurora";
export const THEME_LOOKS: readonly ThemeLook[] = ["plain", "aurora"];
export const isThemeLook = (v: unknown): v is ThemeLook => v === "plain" || v === "aurora";

export interface ThemePreset {
  key: string;
  primary: string;
  secondary: string;
  look: ThemeLook;
  radius?: number;
  intensity?: number;
}

export const THEME_PRESETS: readonly ThemePreset[] = [
  { key: "neosleep", primary: DEFAULT_PRIMARY, secondary: DEFAULT_SECONDARY, look: "plain" },
  { key: "ocean", primary: "#1D5FA8", secondary: "#E08A1E", look: "plain" },
  { key: "plum", primary: "#7A3E9D", secondary: "#2E8F6B", look: "plain" },
  { key: "sunset", primary: "#B5471F", secondary: "#3F5F8F", look: "plain" },
  { key: "forest", primary: "#2F6B3A", secondary: "#8A6A2E", look: "plain" },
  { key: "graphite", primary: "#374151", secondary: "#0E8F82", look: "plain" },
  { key: "aurora", primary: "#6D4DE0", secondary: "#FF6FB1", look: "aurora", radius: 20, intensity: 100 },
  { key: "lagoon", primary: "#0E7C86", secondary: "#F2A65A", look: "aurora", radius: 18, intensity: 90 },
];

export const DEFAULT_THEME: TenantTheme = {
  primary: DEFAULT_PRIMARY,
  secondary: DEFAULT_SECONDARY,
  radius: DEFAULT_RADIUS,
  intensity: DEFAULT_INTENSITY,
  preset: "neosleep",
  look: "plain",
};

const HEX = /^#[0-9a-f]{6}$/i;
export const isHexColor = (s: unknown): s is string => typeof s === "string" && HEX.test(s);

type Rgb = [number, number, number];
const toRgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const toHex = (c: Rgb): string =>
  "#" + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("");

function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two #rrggbb colors, 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** White or near-black, whichever reads better on `bg`. */
export function onColor(bg: string): string {
  // Pure black, not near-black: white/black together always reach at least ~4.58:1, near-black does not on mid-tones.
  return contrastRatio(bg, "#ffffff") >= contrastRatio(bg, "#000000") ? "#ffffff" : "#000000";
}

/** Blends `hex` toward `target` by `amount` (0 to 1). */
export function mixColors(hex: string, target: string, amount: number): string {
  const a = toRgb(hex);
  const b = toRgb(target);
  return toHex(a.map((v, i) => v + (b[i]! - v) * amount) as Rgb);
}

/** Pulls the color toward grey; intensity 100 returns it unchanged. */
export function applyIntensity(hex: string, intensity: number): string {
  if (intensity >= 100) return hex;
  const [r, g, b] = toRgb(hex);
  const grey = r * 0.3 + g * 0.59 + b * 0.11;
  const k = Math.max(0, intensity) / 100;
  return toHex([grey + (r - grey) * k, grey + (g - grey) * k, grey + (b - grey) * k]);
}

/** Darker shade used for hover and pressed states. */
export const hoverShade = (hex: string): string => mixColors(hex, "#000000", 0.22);

/** Lighter variant of a color for dark surfaces: lightened until it reads at 4.5:1 on `surface`. */
export function darkSurfaceVariant(hex: string, surface = "#1e1e1e"): string {
  let out = hex;
  for (let step = 1; step <= 20 && contrastRatio(out, surface) < MIN_CONTRAST; step++) {
    out = mixColors(hex, "#ffffff", step * 0.05);
  }
  return out;
}

/** Why a primary can't be used, or null when it is fine. */
export function primaryProblem(hex: string): "invalid" | "too-light" | null {
  if (!isHexColor(hex)) return "invalid";
  return contrastRatio(hex, "#ffffff") < MIN_PRIMARY_ON_WHITE ? "too-light" : null;
}

interface Shades {
  primary: string;
  onPrimary: string;
  primaryDarken: string;
  secondary: string;
  onSecondary: string;
  /** The secondary as text or a thin line on this mode's content sheet: pulled until it reads at 4.5:1. */
  secondaryText: string;
}

/** Everything the app paints from a tenant theme. */
export interface ResolvedTheme {
  light: Shades;
  dark: Shades;
  radius: number;
}

export function resolveTheme(theme: TenantTheme): ResolvedTheme {
  const primary = applyIntensity(theme.primary, theme.intensity);
  const secondary = theme.secondary;
  const darkPrimary = darkSurfaceVariant(primary);
  const darkSecondary = darkSurfaceVariant(secondary);
  return {
    light: {
      primary,
      onPrimary: onColor(primary),
      primaryDarken: hoverShade(primary),
      secondary,
      onSecondary: onColor(secondary),
      secondaryText: lightSurfaceVariant(secondary),
    },
    dark: {
      primary: darkPrimary,
      onPrimary: onColor(darkPrimary),
      primaryDarken: hoverShade(darkPrimary),
      secondary: darkSecondary,
      onSecondary: onColor(darkSecondary),
      secondaryText: darkSecondary,
    },
    radius: theme.radius,
  };
}

/** Darkened until it reads at 4.5:1 on a white sheet (the counterpart of darkSurfaceVariant). */
export function lightSurfaceVariant(hex: string, surface = "#ffffff"): string {
  let out = hex;
  for (let step = 1; step <= 20 && contrastRatio(out, surface) < MIN_CONTRAST; step++) {
    out = mixColors(hex, "#000000", step * 0.05);
  }
  return out;
}

/** Buttons stay pills from the default roundness up; a squarer theme squares them too. */
export function buttonRadius(radius: number): string {
  return radius >= DEFAULT_RADIUS ? "9999px" : `${Math.round(radius * 1.5)}px`;
}

/** Page backdrop of the aurora look: two colour glows (primary top right, secondary bottom left) over a deep or pale base. */
export function auroraBackground(primary: string, secondary: string, intensity: number, mode: "light" | "dark"): string {
  const glow = Math.round((mode === "dark" ? 0.5 : 0.34) * intensity);
  const base = mode === "dark" ? "#0a0f24" : "#f5f3ff";
  const mix = (c: string, pct: number) => `color-mix(in srgb, ${c} ${pct}%, transparent)`;
  return (
    `radial-gradient(70% 55% at 92% -8%, ${mix(primary, glow)}, transparent 62%),` +
    `radial-gradient(60% 55% at -6% 108%, ${mix(secondary, glow)}, transparent 60%),` +
    `radial-gradient(45% 40% at 62% 118%, ${mix(primary, Math.round(glow * 0.6))}, transparent 60%),${base}`
  );
}

/** The CSS custom properties a theme sets on the page, one block per mode. */
export function themeCss(theme: TenantTheme): string {
  const r = resolveTheme(theme);
  const radius = theme.radius;
  const shape =
    `--pwa-radius:${radius}px !important;--pwa-radius-pill:${buttonRadius(radius)} !important;` +
    `--pwa-sheet-radius:${Math.round((radius * 4) / 3)}px !important;--pwa-modal-radius:${Math.min(40, Math.round((radius * 7) / 3))}px !important;` +
    `--pwa-list-row-radius:${radius + 2}px !important;`;
  const block = (s: Shades, mode: "light" | "dark") =>
    `--pwa-primary:${s.primary} !important;--pwa-primary-hover:${s.primaryDarken} !important;--pwa-secondary:${s.secondary} !important;` +
    `--pwa-on-secondary:${s.onSecondary} !important;--pwa-secondary-text:${s.secondaryText} !important;` +
    (theme.look === "aurora" ? `--pwa-aurora:${auroraBackground(s.primary, s.secondary, theme.intensity, mode)} !important;` : "");
  // html:root outranks the app's [data-theme] blocks; !important beats the inline vars applyToDom sets from primary_color.
  return `html:root{${block(r.light, "light")}${shape}}html:root[data-theme="dark"]{${block(r.dark, "dark")}}`;
}
