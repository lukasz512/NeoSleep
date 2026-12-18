import { test, expect } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/** CORE-389: real API + Postgres login, then focus a sidebar item by keyboard and read the computed ring. */
test.skip(
  ({ browserName }) => browserName !== "chromium",
  "app logic only, not browser-engine-dependent",
);

test("@CORE-389 AC1 a keyboard-focused sidebar item has a 2px inset ring", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  const item = page.locator("nav a.v-list-item").first();
  await expect(item).toBeVisible({ timeout: 30_000 });
  // Move focus into the sidebar, then step with the keyboard so :focus-visible applies.
  await item.evaluate((el) => (el as HTMLElement).focus());
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  const ring = await item.evaluate((el) => {
    const s = getComputedStyle(el);
    return {
      width: s.outlineWidth,
      offset: s.outlineOffset,
      style: s.outlineStyle,
    };
  });
  expect(ring).toEqual({ width: "2px", offset: "-2px", style: "solid" });
});
