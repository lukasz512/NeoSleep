import { test, expect } from "@playwright/test";
import { E2E_EMAIL, e2ePassword } from "./credentials";

/** CORE-359: Patients sits on the phone bottom bar. Real API and Postgres. Chromium only. */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");
test.use({ viewport: { width: 390, height: 844 } });

test("@CORE-359 AC3 the signed-in phone bottom bar shows Patients", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  const primary = page.locator(".mobile-nav-panel__cell--primary .mobile-bottom-nav-item");
  await expect(primary.first()).toBeVisible();
  await expect(primary.filter({ hasText: "Patients" })).toHaveCount(1);
});
