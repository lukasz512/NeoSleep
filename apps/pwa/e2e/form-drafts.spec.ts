import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/**
 * CORE-563: an unsaved form survives a reload as a draft the rep can restore or discard.
 * Real API and Postgres. Chromium only: the logic is not browser-engine-dependent.
 */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

const bar = (page: Page) => page.getByTestId("form-draft-bar");

async function openLeadForm(page: Page, navigate = true) {
  if (navigate) await page.goto("/leads");
  await page.getByRole("button", { name: "Add lead" }).first().click();
  await expect(page.getByLabel("Last name")).toBeVisible();
}

async function openPatientForm(page: Page, navigate = true) {
  if (navigate) await page.goto("/patients");
  await page.getByRole("button", { name: "Add patient" }).first().click();
  await expect(page.getByLabel("Last name")).toBeVisible();
}

test("@CORE-563 AC1 a typed new-lead form comes back after a reload and Restore refills it", async ({ page }) => {
  test.slow();
  await signIn(page);
  await openLeadForm(page);
  await page.getByLabel("Last name").fill("Draftowski");
  await page.waitForTimeout(800); // typing pause before the draft is stored
  await page.reload();
  await openLeadForm(page, false);
  await expect(bar(page)).toBeVisible();
  await page.screenshot({ path: "test-results/core-563-draft-bar.png" });
  await page.getByTestId("form-draft-restore").click();
  await expect(bar(page)).toHaveCount(0);
  await expect(page.getByLabel("Last name")).toHaveValue("Draftowski");
});

test("@CORE-563 AC2 a discarded draft is gone after the next reload", async ({ page }) => {
  test.slow();
  await signIn(page);
  await openLeadForm(page);
  await page.getByLabel("Last name").fill("Discardowski");
  await page.waitForTimeout(800);
  await page.reload();
  await openLeadForm(page, false);
  await page.getByTestId("form-draft-discard").click();
  await expect(bar(page)).toHaveCount(0);
  await page.reload();
  await openLeadForm(page, false);
  await expect(bar(page)).toHaveCount(0);
});

test("@CORE-563 AC3 a patient draft lives in the tab only: a new tab is not offered it", async ({ page, context }) => {
  test.slow();
  await signIn(page);
  await openPatientForm(page);
  await page.getByLabel("Last name").fill("Tabowski");
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("app-form-draft:")))).toEqual([]);
  expect((await page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith("app-form-draft:")))).length).toBe(1);
  await page.reload();
  await openPatientForm(page, false);
  await expect(bar(page)).toBeVisible();
  const other = await context.newPage();
  await openPatientForm(other);
  await expect(bar(other)).toHaveCount(0);
});

test("@CORE-563 AC4 signing out removes drafts", async ({ page }) => {
  test.slow();
  await signIn(page);
  await openLeadForm(page);
  await page.getByLabel("Last name").fill("Logoutowski");
  await page.waitForTimeout(800);
  expect((await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("app-form-draft:")))).length).toBe(1);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /discard|yes/i }).last().click().catch(() => undefined);
  await page.locator(".layout-user-btn").click();
  await page.getByRole("button", { name: "Log out" }).click();
  await page.waitForURL("**/login");
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("app-form-draft:")))).toEqual([]);
});

test("@CORE-563 AC5 a lead draft is not offered in the patient form", async ({ page }) => {
  test.slow();
  await signIn(page);
  await openLeadForm(page);
  await page.getByLabel("Last name").fill("Otherowski");
  await page.waitForTimeout(800);
  await openPatientForm(page);
  await expect(bar(page)).toHaveCount(0);
});
