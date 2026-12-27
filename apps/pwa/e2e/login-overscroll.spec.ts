import { test, expect } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

test("@CORE-732 AC1 login ground matches the layout, no bounce", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator(".layout-public")).toBeVisible();
  const { html, body, bounce } = await page.evaluate(() => ({
    html: getComputedStyle(document.documentElement).backgroundColor,
    body: getComputedStyle(document.body).backgroundColor,
    bounce: getComputedStyle(document.documentElement).overscrollBehaviorY,
  }));
  const allowed = ["rgb(232, 245, 244)", "rgb(17, 17, 17)"];
  expect(allowed).toContain(html);
  expect(allowed).toContain(body);
  expect(bounce).toBe("none");
});

test("@CORE-732 AC2 version sits inside the login card, flat", async ({ page }) => {
  await page.goto("/login");
  const card = page.locator(".auth-view__card");
  const ver = card.getByTestId("login-version");
  await expect(ver).toBeVisible();
  await expect(ver).toContainText(/\d/);
  const bg = await ver.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(bg).toBe("rgba(0, 0, 0, 0)");
  await page.waitForTimeout(7000); // entry animation settles before the shot
  await page.screenshot({ path: "../../docs/worker-screenshots/CORE-732/after-390-login.png" });
});
