import { test, expect } from "@playwright/test";

/**
 * CORE-477: a slow start (cold API, slow network) must not leave the user staring
 * at a silent splash. The real app runs; only its entry module is held back for a
 * few seconds, the way a slow network or a cold start would.
 */
test.describe("boot splash wait", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "static splash logic, not browser-engine-dependent");

  test("@CORE-477 AC2 a slow app start shows the logo and the taking-longer line, then the login form", async ({ page }) => {
    await page.route("**/src/main.ts*", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 6500));
      await route.continue();
    });
    await page.goto("/login", { waitUntil: "commit" });

    const splash = page.locator("#boot-splash");
    await expect(splash.locator(".boot-splash__logo:visible")).toBeVisible();
    await expect(splash.locator(".boot-splash__status")).toHaveText(/^Loading is taking longer than usual\.{3}$/, { timeout: 6000 });

    await expect(page.getByLabel("Email", { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(splash).toHaveCount(0);
  });
});
