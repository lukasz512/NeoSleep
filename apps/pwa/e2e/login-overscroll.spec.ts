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
