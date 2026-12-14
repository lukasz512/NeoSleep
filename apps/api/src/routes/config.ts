import { Router, type Router as RouterType, type Request, type Response } from "express";
import { getAppConfig, updateAppConfig, setTenantTheme, parseTheme, type AppConfigUpdate, getI18nOverrides, upsertI18nOverrides } from "../db.js";
import { asyncHandler } from "../middleware/errorHandler.js";
import { requireRole } from "../middleware/requireRole.js";

export const configRouter: RouterType = Router();

/** GET /api/config/app – app theme/branding (public, used by website and rep-app). */
configRouter.get(
  "/config/app",
  asyncHandler(async (_req: Request, res: Response) => {
    const config = await getAppConfig();
    res.json(config);
  })
);

/** Shape of the PATCH /api/config/app request body. */
interface AppConfigPatchBody {
  primary_color?: unknown;
  secondary_color?: unknown;
  primary_color_dark?: unknown;
  secondary_color_dark?: unknown;
  border_radius?: unknown;
  logo_url?: unknown;
  surface_color?: unknown;
  hero_container_style?: unknown;
  color_scheme?: unknown;
}

/** PATCH /api/config/app – update theme (admin only). */
configRouter.patch(
  "/config/app",
  requireRole("admin", "manager"),
  asyncHandler(async (req: Request, res: Response) => {
    const body = req.body as AppConfigPatchBody;
    const updates: AppConfigUpdate = {};
    const normHex = (s: unknown) =>
      typeof s === "string" && s.trim() ? s.trim().toLowerCase() : "";
    if (normHex(body.primary_color)) {
      updates.primary_color = normHex(body.primary_color);
    }
    if (normHex(body.secondary_color)) {
      updates.secondary_color = normHex(body.secondary_color);
    }
    if (normHex(body.primary_color_dark)) {
      updates.primary_color_dark = normHex(body.primary_color_dark);
    }
    if (normHex(body.secondary_color_dark)) {
      updates.secondary_color_dark = normHex(body.secondary_color_dark);
    }
    if (typeof body.border_radius === "string" && body.border_radius.trim()) {
      updates.border_radius = body.border_radius.trim();
    }
    if (body.logo_url !== undefined) {
      updates.logo_url = typeof body.logo_url === "string" ? body.logo_url.trim() || null : null;
    }
    if (normHex(body.surface_color)) {
      updates.surface_color = normHex(body.surface_color);
    }
    if (body.hero_container_style === "wide" || body.hero_container_style === "compact") {
      updates.hero_container_style = body.hero_container_style;
    }
    if (body.color_scheme === "light" || body.color_scheme === "dark") {
      updates.color_scheme = body.color_scheme;
    }
    const config = await updateAppConfig(updates);
    res.json(config);
  })
);

/** Relative luminance of a #rrggbb color (WCAG). */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** PUT /api/config/theme – admin picks the tenant's primary/secondary colors, corner radius and intensity (CORE-449). */
configRouter.put(
  "/config/theme",
  requireRole("admin"),
  asyncHandler(async (req: Request, res: Response) => {
    const theme = parseTheme(req.body);
    if (!theme) {
      res.status(400).json({ error: "Invalid theme: primary and secondary as #rrggbb, radius 0-24, intensity 40-100, look plain or aurora." });
      return;
    }
    // A primary this light would vanish against white cards (WCAG non-text contrast, 3:1).
    if (1.05 / (luminance(theme.primary) + 0.05) < 3) {
      res.status(400).json({ error: "Primary color is too light to read on white." });
      return;
    }
    await setTenantTheme(theme);
    res.json(await getAppConfig());
  })
);

/** DELETE /api/config/theme – back to the app's own teal. */
configRouter.delete(
  "/config/theme",
  requireRole("admin"),
  asyncHandler(async (_req: Request, res: Response) => {
    await setTenantTheme(null);
    res.json(await getAppConfig());
  })
);

/** GET /api/config/i18n – DB label overrides (public, layered on top of static JSON in frontend). */
configRouter.get(
  "/config/i18n",
  asyncHandler(async (_req: Request, res: Response) => {
    const overrides = await getI18nOverrides();
    res.json(overrides);
  })
);

/** PATCH /api/config/i18n – upsert label overrides (admin only).
 *  Body: { locale: "en" | "pl" | "es", overrides: { "key": "value" | null } }
 *  null value removes the override (falls back to static JSON).
 */
configRouter.patch(
  "/config/i18n",
  requireRole("admin", "manager"),
  asyncHandler(async (req: Request, res: Response) => {
    const { locale, overrides } = req.body as { locale?: string; overrides?: Record<string, string | null> };
    if (!locale || typeof locale !== "string" || !["en", "pl", "mx"].includes(locale)) {
      res.status(400).json({ error: "locale must be one of: en, pl, mx" });
      return;
    }
    if (!overrides || typeof overrides !== "object" || Array.isArray(overrides)) {
      res.status(400).json({ error: "overrides must be an object { key: value | null }" });
      return;
    }
    const updated = await upsertI18nOverrides(locale, overrides);
    res.json(updated);
  })
);
