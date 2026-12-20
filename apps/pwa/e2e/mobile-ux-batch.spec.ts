import { test, expect } from "@playwright/test";
import { E2E_EMAIL, e2ePassword } from "./credentials";

/** CORE-675: phone UX batch. Real API and Postgres. Chromium only. */
test.skip(({ browserName }) => browserName !== "chromium", "layout logic only, not browser-engine-dependent");
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

async function signIn(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

test("@CORE-675 AC1 bottom-nav tab has a pressed state", async ({ page }) => {
  await signIn(page);
  const tab = page.locator(".mobile-bottom-nav-item").first();
  await expect(tab).toBeVisible();
  const box = await tab.boundingBox();
  if (!box) throw new Error("tab not laid out");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  const transform = await tab.evaluate((el) => getComputedStyle(el).transform);
  await page.mouse.up();
  expect(transform).not.toBe("none");
});

test("@CORE-675 AC4 page has no tap highlight", async ({ page }) => {
  await signIn(page);
  const color = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("-webkit-tap-highlight-color"));
  expect(color).toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
});
