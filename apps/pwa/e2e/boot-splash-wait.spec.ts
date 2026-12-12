import { test, expect } from "@playwright/test";

/**
 * CORE-477: a slow API (cold start) must not leave the user staring at silent
 * orbs. The real app and the real API run; only the session check is held back
 * for a few seconds, the way a cold Cloud Run instance would.
 */
test.describe("boot splash wait", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "static splash logic, not browser-engine-dependent");

  test("@CORE-477 AC2 a slow session check shows the logo and the taking-longer line, then the login form", async ({ page }) => {
    await page.route("**/auth/session", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 7000));
      await route.continue();
    });
    await page.goto("/login");

    const splash = page.locator("#boot-splash");
    await expect(splash.locator(".boot-splash__logo:visible")).toBeVisible();
    await expect(splash.locator(".boot-splash__status")).toHaveText(/^Taking longer than usual\.{3}$/, { timeout: 6000 });

    await expect(page.getByLabel("Email", { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(splash).toHaveCount(0);
  });
});
