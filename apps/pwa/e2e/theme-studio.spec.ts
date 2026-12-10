import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, E2E_EMAIL, e2ePassword } from "./credentials";

/** CORE-449: the admin Theme studio. Real API and Postgres. Chromium only. */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");
test.use({ viewport: { width: 1280, height: 800 } });

async function signIn(page: Page, email: string = E2E_ADMIN_EMAIL) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

async function openStudio(page: Page) {
  await page.getByRole("button", { name: "User menu" }).first().click();
  await page.getByTestId("user-menu-app-theme").click();
  await expect(page.getByTestId("theme-preset-ocean")).toBeVisible();
}

const primaryVar = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--pwa-primary").trim().toLowerCase());

test.afterEach(async ({ page }) => {
  // Leave the shared dev tenant on its own teal.
  await page.request.delete("/api/v1/config/theme").catch(() => undefined);
});

test("@CORE-449 AC1 a saved preset repaints the app and survives a reload", async ({ page }) => {
  await signIn(page);
  await openStudio(page);
  await page.getByTestId("theme-preset-ocean").click();
  await expect.poll(() => primaryVar(page)).toBe("#1d5fa8");
  await page.getByTestId("theme-save").click();
  await page.reload();
  await expect.poll(() => primaryVar(page)).toBe("#1d5fa8");
});

test("@CORE-449 AC2 Reset puts the NeoSleep teal back, also after a reload", async ({ page }) => {
  await signIn(page);
  await openStudio(page);
  await page.getByTestId("theme-preset-plum").click();
  await page.getByTestId("theme-save").click();
  await expect.poll(() => primaryVar(page)).toBe("#7a3e9d");
  await page.getByTestId("theme-reset").click();
  await page.reload();
  await expect.poll(() => primaryVar(page)).not.toBe("#7a3e9d");
  await expect(page.locator("style#tenant-theme")).toHaveCount(0);
});

test("@CORE-449 AC3 the account menu shows the Theme entry to an admin", async ({ page }) => {
  await signIn(page);
  await page.getByRole("button", { name: "User menu" }).first().click();
  await expect(page.getByTestId("user-menu-app-theme")).toBeVisible();
});

test("@CORE-449 AC3 a rep's account menu has no Theme entry", async ({ page }) => {
  await signIn(page, E2E_EMAIL);
  await page.getByRole("button", { name: "User menu" }).first().click();
  await expect(page.getByTestId("user-menu-report-problem")).toBeVisible();
  await expect(page.getByTestId("user-menu-app-theme")).toHaveCount(0);
});

test("@CORE-449 AC4 a primary too light to read is flagged and not saved", async ({ page }) => {
  await signIn(page);
  await openStudio(page);
  await page.getByTestId("theme-primary").fill("#f5f5f5");
  await expect(page.getByTestId("theme-primary-error")).toBeVisible();
  await expect(page.getByTestId("theme-save")).toBeDisabled();
});

test("@CORE-449 AC5 the button text color stays readable after picking a light secondary", async ({ page }) => {
  await signIn(page);
  await openStudio(page);
  await page.getByTestId("theme-secondary").fill("#ffd54f");
  await expect(page.getByTestId("theme-contrast")).toBeVisible();
  const ratio = await page.getByTestId("theme-contrast").innerText();
  const numbers = (ratio.match(/\d+(\.\d+)?/g) ?? []).map(Number);
  expect(Math.max(...numbers)).toBeGreaterThanOrEqual(4.5);
});
