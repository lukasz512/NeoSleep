import { test, expect, type Page } from "@playwright/test";
import { E2E_EMAIL, e2ePassword } from "./credentials";

/** CORE-444: sticky headers add no fill on the glass sheet. Real API and Postgres. Chromium only. */
test.skip(({ browserName }) => browserName !== "chromium", "CSS paint, not browser-engine-dependent");

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

test("@CORE-444 AC1 a list's table header cells are translucent glass, not an opaque slab", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await signIn(page);
  await page.goto("/patients");
  const th = page.locator("table thead th").first();
  await expect(th).toBeVisible();
  const alpha = await th.evaluate((el) => {
    const m = getComputedStyle(el).backgroundColor.match(/rgba?\(([^)]+)\)/);
    const parts = (m?.[1] ?? "").split(",").map((x) => parseFloat(x));
    return parts.length === 4 ? parts[3] : 1;
  });
  // Glass, not the opaque sheet colour.
  expect(alpha).toBeLessThan(1);
});

test("@CORE-444 AC2 the record toolbar has no fill at rest", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await signIn(page);
  await page.goto("/patients");
  await page.locator("table tbody tr").first().click();
  const bar = page.locator(".record-toolbar-bg").first();
  await expect(bar).toBeAttached();
  const bg = await bar.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(bg).toMatch(/rgba\(\d+, \d+, \d+, 0\)|rgba\(0, 0, 0, 0\)/);
});
