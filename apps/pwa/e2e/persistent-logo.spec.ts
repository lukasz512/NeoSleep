import { test, expect } from "@playwright/test";
import { E2E_EMAIL, e2ePassword } from "./credentials";

/**
 * CORE-498: one logo element lives from the boot splash through the login
 * screen and the sign-in wait, and ends on the app bar's own logo spot.
 * The real app and API run; only the entry module is held back so the splash
 * phase is observable.
 */
test.describe("persistent logo", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "layout choreography, not browser-engine-dependent");

  test("@CORE-498 AC4 the logo persists through splash, login and sign-in, then lands on the app bar", async ({ page }) => {
    await page.route("**/src/main.ts*", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      await route.continue();
    });
    await page.goto("/login", { waitUntil: "commit" });

    const logo = page.locator("#neo-flying-logo");
    await expect(logo).toBeVisible();

    await expect(page.getByLabel("Email", { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(logo).toBeVisible();

    await page.getByLabel("Email", { exact: true }).fill(E2E_EMAIL);
    await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
    await page.getByRole("button", { name: "Sign in" }).click();

    await page.waitForURL("**/leads");
    await expect(logo).toBeVisible();

    await expect(logo).toHaveCount(0, { timeout: 15_000 });
    await expect(page.locator(".layout-app__bar-logo-link")).toBeVisible();
    await expect(page.locator(".layout-app__bar-logo-link")).toHaveCSS("visibility", "visible");
  });
});
