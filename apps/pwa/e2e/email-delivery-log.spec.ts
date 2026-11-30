import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/**
 * NEO-280: the doctor's Emails tab against the real API and Postgres — no harness
 * page, no stubbed /api. The doctor is seeded by apps/api/scripts/seed-e2e-user.ts.
 * The tab loads the unified email_send log of that doctor (nothing was sent to the
 * seeded one, so the list is empty) and must survive a reload.
 * App logic, not engine-dependent: chromium only.
 */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");

function practitionerId(): string {
  const id = process.env.E2E_PRACTITIONER_ID;
  if (!id) throw new Error("E2E_PRACTITIONER_ID is unset — globalSetup did not seed the doctor");
  return id;
}

async function login(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

test("@NEO-280 AC2 AC8 the doctor's Emails tab loads the email log from the API and keeps it after a reload", async ({ page }) => {
  await login(page);
  const loaded = page.waitForResponse((r) => r.url().includes(`/api/v1/practitioner/${practitionerId()}/email-sends`) && r.request().method() === "GET");
  await page.goto(`/hcp/${practitionerId()}?tab=emails`);
  expect((await loaded).status()).toBe(200);
  await expect(page.getByTestId("practitioner-emails")).toBeVisible();

  await page.reload();
  await expect(page.getByTestId("practitioner-emails")).toBeVisible();
});
