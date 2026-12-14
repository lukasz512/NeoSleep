import { test, expect, type Page } from "@playwright/test";
import { E2E_EMAIL, e2ePassword } from "./credentials";

/** CORE-444: sticky headers add no opaque fill on the glass sheet. Real API and Postgres. Chromium only. */
test.skip(({ browserName }) => browserName !== "chromium", "CSS paint, not browser-engine-dependent");
test.use({ viewport: { width: 1280, height: 800 } });

async function openPatients(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  // Same path as CORE-456 AC4: click the nav link, then wait for the list to settle.
  await page.getByRole("link", { name: /patients/i }).first().click();
  await page.waitForURL("**/patients");
  await expect(page.locator(".app-entity-list__table thead th").first()).toBeVisible({ timeout: 20_000 });
}

test("@CORE-444 AC1 a list's table header cells are glass (blur, translucent fill), not an opaque slab", async ({ page }) => {
  await openPatients(page);
  const th = page.locator(".app-entity-list__table thead th").first();
  const style = await th.evaluate((el) => ({ blur: getComputedStyle(el).backdropFilter, bg: getComputedStyle(el).backgroundColor }));
  expect(style.blur).toContain("blur");
  // An opaque sheet fill would serialise as rgb(...) with no alpha channel.
  expect(style.bg).not.toMatch(/^rgb\(\d+, \d+, \d+\)$/);
});

test("@CORE-444 AC2 the record toolbar has no opaque fill at rest", async ({ page }) => {
  await openPatients(page);
  await page.locator(".app-entity-list__table tbody tr").first().click();
  await page.waitForURL(/\/patients\/[^/]+/);
  // The record toolbar exists on phones only (ItemDetailLayout phoneToolbar).
  await page.setViewportSize({ width: 390, height: 844 });
  const bar = page.locator(".record-toolbar-bg").first();
  await expect(bar).toBeAttached({ timeout: 20_000 });
  const bg = await bar.evaluate((el) => getComputedStyle(el).backgroundColor);
  // At rest --rh-rule is 0, so the fill is fully transparent.
  expect(bg).toMatch(/^rgba\(\d+, \d+, \d+, 0\)$/);
});
