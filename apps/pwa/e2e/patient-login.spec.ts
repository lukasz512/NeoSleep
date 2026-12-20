import { test, expect } from "@playwright/test";

/**
 * NEO-335: the patient app's door, real API and Postgres, no harness page. A code can't be read from outside (it is
 * stored hashed), so the right-code path is proven in apps/api/src/patient-login.spec.ts; here: the guard, the
 * email → code steps against the real endpoint, and a wrong code. Story: docs/stories/neo-335-patient-app-login.md.
 */
test("@NEO-335 AC8 a signed-out visitor who opens /p lands on the patient sign-in, and a staff route stays staff-only", async ({ page }) => {
  await page.goto("/p");
  await page.waitForURL(/\/p\/login/);
  await expect(page.getByTestId("patient-login-email")).toBeVisible();

  await page.goto("/patients");
  await page.waitForURL(/\/login/);
  expect(new URL(page.url()).pathname).toBe("/login");
});

test("@NEO-333 AC3 @NEO-335 AC9 email, then code, a wrong code is refused and a new one can be requested", async ({ page }) => {
  await page.goto("/p/login");
  await page.getByTestId("patient-login-email").locator("input").fill("nobody-e2e@example.com");
  await page.getByTestId("patient-login-send").click();

  // Same next step whether or not the email is known: nothing is revealed.
  const code = page.getByTestId("patient-login-code");
  await expect(code).toBeVisible();

  await code.locator("input").fill("000000");
  await page.getByTestId("patient-login-verify").click();
  await expect(page.getByText("That code didn't work")).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/p/login");

  await page.getByTestId("patient-login-resend").click();
  await expect(code).toBeVisible();
});
