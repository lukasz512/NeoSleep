import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/** CORE-545: the loading ring. The list request is only delayed, never faked. Real API and Postgres. Chromium only. */
test.skip(({ browserName }) => browserName !== "chromium", "CSS animations, not browser-engine-dependent");

async function signIn(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

const animationOf = (page: Page, selector: string, pseudo?: string) =>
  page.locator(selector).first().evaluate((el, p) => getComputedStyle(el, p ?? undefined).animationName, pseudo ?? null);

test("@CORE-545 AC1 a loading screen shows the turning ring", async ({ page }) => {
  await signIn(page);
  await page.route("**/api/v1/document-content", async (route) => {
    await new Promise((r) => setTimeout(r, 3000));
    await route.continue();
  });
  await page.goto("/documents");
  await expect(page.locator(".app-spinner").first()).toBeVisible();
  expect(await animationOf(page, ".app-spinner")).toContain("app-spinner-turn");
});
