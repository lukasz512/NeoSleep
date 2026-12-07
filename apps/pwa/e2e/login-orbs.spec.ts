import { test, expect } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/**
 * CORE-376: the login backdrop is one fixed composition of three orbs, the orbs hand over to the
 * app shell on login, and the search intro starts a couple of seconds later. Real API and
 * Postgres, no harness page. App logic: chromium only.
 */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");

test("@CORE-376 AC1 the login page shows three orbs, the big one partly off-screen", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator(".auth-orbs__anchor")).toHaveCount(3);
  const viewport = page.viewportSize();
  const big = await page.locator(".auth-orbs__anchor--big .auth-orbs__orb").boundingBox();
  expect(viewport).not.toBeNull();
  expect(big).not.toBeNull();
  if (!viewport || !big) return;
  expect(big.x + big.width).toBeGreaterThan(viewport.width);
  expect(big.y + big.height).toBeGreaterThan(viewport.height);
});

test("@CORE-376 AC2 @CORE-376 AC3 login hands over to the shell, then the search intro plays about 2 s later", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  const trigger = page.getByTestId("gs-trigger");
  await expect(trigger).toBeVisible();
  await expect(trigger).not.toHaveClass(/gs-trigger--intro/);
  await expect(trigger).toHaveClass(/gs-trigger--intro/, { timeout: 6000 });
});
