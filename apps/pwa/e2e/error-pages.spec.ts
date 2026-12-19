import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/**
 * CORE-568: the 404 page with the jump game and the 500 page. Real API and Postgres;
 * the broken-chunk case blocks one lazy view file with the browser's own routing.
 */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");

const PATIENTS_CHUNK = /PatientsView\.vue/;

async function signIn(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

test("@CORE-568 AC1 an unknown link shows the 404 page, keeps the URL, and Go home leaves it", async ({ page }) => {
  await page.goto("/no-such-page-568");
  await expect(page.getByTestId("not-found-page")).toBeVisible();
  await expect(page.locator(".app-mascot--not-found")).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/no-such-page-568");

  await page.getByTestId("error-go-home").click();
  await expect(page).toHaveURL(/\/login/);

  await signIn(page);
  await page.goto("/still/not/here");
  await expect(page.getByTestId("not-found-page")).toBeVisible();
  await expect(page.locator(".layout-root")).toBeVisible();
  await page.getByTestId("error-go-home").click();
  await expect(page.getByTestId("not-found-page")).toBeHidden();
  expect(new URL(page.url()).pathname).not.toBe("/still/not/here");
});

test("@CORE-568 AC2 AC3 AC5 the game waits for Space, counts up, ends in a fall, and Space restarts it", async ({ page }) => {
  await page.goto("/no-such-page-568");
  await expect(page.getByTestId("bridge-hint")).toBeVisible();
  await page.waitForTimeout(1200);
  await expect(page.getByTestId("bridge-hint")).toBeVisible();
  await expect(page.getByRole("button", { name: /Jump game/ })).toBeVisible();

  await page.keyboard.press("Space");
  await expect(page.getByTestId("bridge-hint")).toBeHidden();
  await expect(page.getByTestId("bridge-score")).not.toHaveText("Score 0");
  await expect(page.getByTestId("bridge-over")).toBeVisible({ timeout: 15000 });

  await page.waitForTimeout(500);
  await page.keyboard.press("Space");
  await expect(page.getByTestId("bridge-over")).toBeHidden();
});

test("@CORE-568 AC4 a screen that fails to load lands on the 500 page with a way out", async ({ page }) => {
  await signIn(page);
  await expect(page.getByRole("link", { name: "Patients", exact: true }).first()).toBeVisible();
  await page.route(PATIENTS_CHUNK, (route) => route.abort());
  await page.getByRole("link", { name: "Patients", exact: true }).first().click();
  await expect(page.getByTestId("server-error-page")).toBeVisible();
  await expect(page.locator(".app-mascot--error")).toBeVisible();
  await expect(page.getByTestId("error-retry")).toBeVisible();
  expect(new URL(page.url()).searchParams.get("from")).toContain("/patients");

  await page.unroute(PATIENTS_CHUNK);
  await page.getByTestId("error-go-home").click();
  await expect(page.getByTestId("server-error-page")).toBeHidden();
});
