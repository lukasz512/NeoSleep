import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, E2E_EMAIL, e2ePassword } from "./credentials";

/**
 * CORE-351: the magnifier is icon-only, shows the AI hint once per login session and keeps the
 * shortcut chip inside the palette. Real API and Postgres, no harness page. App logic: chromium only.
 */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");

async function login(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

test("@CORE-351 AC1 the idle trigger is the icon only and the shortcut shows inside the palette", async ({ page }) => {
  await login(page, E2E_ADMIN_EMAIL);
  const trigger = page.getByTestId("gs-trigger");
  await expect(trigger).toBeVisible();
  await expect(trigger).toHaveText("");
  await expect(trigger.locator("kbd")).toHaveCount(0);
  await trigger.click();
  await expect(page.getByRole("dialog").getByTestId("gs-shortcut")).toHaveText(/⌘K|Ctrl K/);
});

test("@CORE-351 AC2 the AI hint plays once for an admin after the shell entrance, not on a reload", async ({ page }) => {
  await login(page, E2E_ADMIN_EMAIL);
  const trigger = page.getByTestId("gs-trigger");
  await expect(trigger).toHaveClass(/gs-trigger--intro/, { timeout: 6000 });
  await expect(trigger).not.toHaveClass(/gs-trigger--intro/, { timeout: 6000 });
  await page.reload();
  await page.waitForTimeout(2500);
  await expect(page.getByTestId("gs-trigger")).not.toHaveClass(/gs-trigger--intro/);
});

test("@CORE-351 AC2 no AI hint for a rep", async ({ page }) => {
  await login(page, E2E_EMAIL);
  await page.waitForTimeout(2500);
  await expect(page.getByTestId("gs-trigger")).not.toHaveClass(/gs-trigger--(intro|breath)/);
});

test("@CORE-351 AC2 no AI hint under reduced motion", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await login(page, E2E_ADMIN_EMAIL);
  await page.waitForTimeout(2500);
  await expect(page.getByTestId("gs-trigger")).not.toHaveClass(/gs-trigger--intro/);
  await ctx.close();
});
