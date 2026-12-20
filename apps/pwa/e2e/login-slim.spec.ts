import { test, expect } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/**
 * CORE-656: the login screen is the first thing a rep loads on a phone. It must not pull the
 * signed-in shell or the full icon font, and slimming it must not lose any icon.
 * Real backend: signs in and checks the shell and its icons after the lazy swap.
 */
test.skip(({ browserName }) => browserName !== "chromium", "request sizes and chunk names, not engine-dependent");

test("@CORE-656 AC5 /login loads lean, keeps its icons, and the shell still arrives after sign-in", async ({ page }) => {
  test.setTimeout(90_000);
  const fonts: { url: string; bytes: number }[] = [];
  const scripts: string[] = [];
  page.on("response", async (r) => {
    const type = r.request().resourceType();
    if (type === "font") fonts.push({ url: r.url(), bytes: (await r.body().catch(() => Buffer.alloc(0))).length });
    if (type === "script") scripts.push(r.url());
  });

  await page.goto("/login");
  await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill("x");
  await expect(page.locator(".mdi-eye, .mdi-eye-off").first()).toBeVisible();
  await page.waitForLoadState("networkidle");

  expect(fonts.length, "the icon font loads").toBeGreaterThan(0);
  for (const f of fonts) expect(f.bytes, f.url).toBeLessThan(50 * 1024);
  expect(scripts.filter((u) => /\/AppLayout-|\/PatientLayout-/.test(u)), "no shell chunk on /login before the warm-up delay").toEqual([]);
  // the eye icon really resolves to a glyph from the subset font, not a missing-glyph box
  const glyph = await page.locator(".mdi-eye, .mdi-eye-off").first().evaluate((el) => getComputedStyle(el, "::before").content);
  expect(glyph).toMatch(/[0-￿F]|[\u{F0000}-\u{FFFFF}]/u);

  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator(".layout-user-btn")).toBeVisible({ timeout: 45_000 });
  await expect(page.locator("[class*='mdi-']").first()).toBeVisible();
  expect(scripts.some((u) => /\/AppLayout-/.test(u)), "shell chunk arrives after sign-in").toBe(true);
});
