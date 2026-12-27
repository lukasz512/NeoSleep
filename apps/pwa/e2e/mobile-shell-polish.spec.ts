import { test, expect } from "@playwright/test";
import { E2E_EMAIL, e2ePassword } from "./credentials";

/** CORE-629: phone shell. Real API and Postgres. Chromium only. */
test.skip(({ browserName }) => browserName !== "chromium", "layout logic only, not browser-engine-dependent");
test.use({ viewport: { width: 390, height: 844 } });

async function signIn(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

test("@CORE-629 AC1 scrolled sheet keeps both top corner masks under the bar", async ({ page }) => {
  await signIn(page);
  await page.evaluate(() => window.scrollTo(0, 400));
  const main = page.locator(".app-shell__main--mobile-corners");
  await expect(main).toHaveCount(1);
  for (const pseudo of ["::before", "::after"]) {
    const pos = await main.evaluate((el, p) => getComputedStyle(el, p).position, pseudo);
    expect(pos).toBe("fixed");
  }
});

test("@CORE-629 AC2 sheet keeps at least 16px of desk on both sides", async ({ page }) => {
  await signIn(page);
  const box = await page.locator(".layout-main__inner").first().boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(16);
  expect(390 - (box!.x + box!.width)).toBeGreaterThanOrEqual(16);
});

test("@CORE-629 AC3 a blur layer sits behind the bottom nav", async ({ page }) => {
  await signIn(page);
  const fade = page.locator(".app-shell__bottom-fade");
  await expect(fade).toHaveCount(1);
  const blur = await fade.evaluate((el) => getComputedStyle(el).backdropFilter);
  expect(blur).toContain("blur");
});

test("@CORE-629 AC4 app bar search, bell and avatar are at least 44px", async ({ page }) => {
  await signIn(page);
  const targets = page.locator(".layout-bar-actions button");
  // The bar renders after the route settles: count() alone reads 0 on a slow runner (CORE-743).
  await expect(targets.first()).toBeVisible();
  const count = await targets.count();
  expect(count).toBeGreaterThanOrEqual(3);
  for (let i = 0; i < count; i++) {
    const box = await targets.nth(i).boundingBox();
    if (!box || box.width === 0) continue;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
});
