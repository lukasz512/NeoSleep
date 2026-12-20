import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, E2E_EMAIL, e2ePassword } from "./credentials";

/**
 * NEO-291: NeoSleep AI lives only in the global search, for every role, and has no menu entry.
 * Real API and Postgres, no harness page. App logic: chromium only.
 */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");

async function login(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

for (const [role, email] of [
  ["admin", E2E_ADMIN_EMAIL],
  ["rep", E2E_EMAIL],
] as const) {
  test(`@NEO-291 AC1 the ${role} has no NeoSleep AI entry in the menu, also after a reload`, async ({ page }) => {
    await login(page, email);
    await expect(page.getByTestId("gs-trigger")).toBeVisible();
    await expect(page.locator('a[href="/ai"]')).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId("gs-trigger")).toBeVisible();
    await expect(page.locator('a[href="/ai"]')).toHaveCount(0);
  });

  test(`@NEO-291 AC2 the ${role} gets Ask NeoSleep AI in the search after typing, also after a reload`, async ({ page }) => {
    await login(page, email);
    await page.reload();
    await page.getByTestId("gs-trigger").click();
    await page.getByTestId("gs-input").fill("how do I invite a doctor");
    await expect(page.getByTestId("gs-ai-entry")).toBeVisible();
  });
}
