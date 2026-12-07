import { test, expect } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/**
 * CORE-390: the palette's coloured ring and glow are not clipped by the panel and run a turn
 * animation. Real API and Postgres, no harness page. App logic: chromium only.
 */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");

test("@CORE-390 AC1 the desktop panel does not clip its glow and the ring turns", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.getByTestId("gs-trigger").click();
  const panel = page.getByRole("dialog");
  await expect(panel).toBeVisible();
  await expect(panel).not.toHaveCSS("overflow", "hidden");
  const names = await page.evaluate(() =>
    document
      .getAnimations()
      .map((a) => (a as CSSAnimation).animationName)
      .filter(Boolean),
  );
  expect(names.some((n) => n.startsWith("gs-turn"))).toBe(true); // Vue scoped CSS suffixes keyframe names
});
