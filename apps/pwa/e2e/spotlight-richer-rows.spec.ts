import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/**
 * CORE-418: the spotlight box's richer rows against the real API and Postgres — no harness
 * page, no stubbed /api. The admin and the patient (Pablo E2E Patient, male, born 1980) are
 * seeded by apps/api/scripts/seed-e2e-user.ts. App logic, not engine-dependent: chromium only.
 */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");
test.describe.configure({ mode: "serial" });

async function login(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 60_000 });
}

async function openBox(page: Page): Promise<void> {
  await page.getByTestId("gs-trigger").click();
  await expect(page.getByTestId("gs-input")).toBeVisible();
}

test("@CORE-418 AC1 a patient row shows sex and age, never the date of birth", async ({ page }) => {
  await login(page);
  await openBox(page);
  await page.getByTestId("gs-input").fill("Pablo");
  const row = page.locator('[data-testid^="gs-option-patient-"]').first();
  await expect(row).toBeVisible({ timeout: 20_000 });
  await expect(row).toContainText(/M · \d{2} y/);
  await expect(row).not.toContainText("1980");
});

test("@CORE-418 AC5 the empty box offers quick actions, and New patient opens the form", async ({ page }) => {
  await login(page);
  await openBox(page);
  await expect(page.getByTestId("gs-action-book-appointment")).toBeVisible();
  await page.getByTestId("gs-action-new-patient").click();
  await expect(page).toHaveURL(/\/patients/);
  await expect(page).not.toHaveURL(/new=1/);
  await expect(page.locator(".pwa-form-dialog")).toBeVisible({ timeout: 20_000 });
});

test("@CORE-418 AC6 a record opened from the box comes back as a recent", async ({ page }) => {
  await login(page);
  await openBox(page);
  await page.getByTestId("gs-input").fill("Pablo");
  const row = page.locator('[data-testid^="gs-option-patient-"]').first();
  await expect(row).toBeVisible({ timeout: 20_000 });
  await row.click();
  await page.waitForURL(/\/patients\/[0-9a-f-]+/);

  await openBox(page);
  await expect(page.locator('[data-testid^="gs-option-recent-patient-"]').first()).toBeVisible();
});

test("@CORE-418 AC3 the Resources group lists library files and opens the Resources page", async ({ page }) => {
  await login(page);
  // "User guide" is a seeded library document; the Resources page lists it under the same title.
  const label = "User gu";

  await openBox(page);
  await page.getByTestId("gs-input").fill(label);
  const row = page.locator('[data-testid^="gs-option-resource-"]').first();
  await expect(row).toBeVisible({ timeout: 20_000 });
  await expect(row).toContainText("User guide");
  await row.click();
  await expect(page).toHaveURL(/\/resources/);
});
