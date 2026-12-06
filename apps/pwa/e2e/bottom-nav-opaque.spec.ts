import { test, expect } from "@playwright/test";
import { E2E_EMAIL, e2ePassword } from "./credentials";

/** CORE-358: the phone bottom bar hides the list under it. Real API and Postgres. Chromium only. */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");
test.use({ viewport: { width: 390, height: 844 } });

test("@CORE-358 AC2 the signed-in bottom bar background is at least 90% opaque", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  const glass = page.locator(".mobile-nav-panel__glass").first();
  await expect(glass).toBeVisible();
  const alpha = await glass.evaluate((el) => {
    const m = getComputedStyle(el).backgroundColor.match(/rgba?\(([^)]+)\)/);
    const parts = m ? m[1].split(/[ ,/]+/).filter(Boolean) : [];
    return parts.length > 3 ? Number(parts[3]) : 1;
  });
  expect(alpha).toBeGreaterThanOrEqual(0.9);
});
