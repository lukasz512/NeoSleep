import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/**
 * CORE-435: when the API is down (e.g. Cloud Run with billing off), Google's edge answers 503
 * without CORS headers and the browser reports a plain network error. The app used to tell
 * doctors "Check your internet connection". Now an online browser says the service is
 * unavailable, calmly, with a code Łukasz recognises; an offline browser keeps the old text.
 * Logs in against the real backend, then fails the patient list request the way the edge does.
 * App logic, not engine-dependent: chromium only.
 */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");
test.describe.configure({ mode: "serial" });

const PATIENT_LIST = /\/api\/v1\/patient(\?|$)/;

async function login(page: Page): Promise<void> {
  const loginResponse = page.waitForResponse((r) => r.url().endsWith("/api/v1/auth/login") && r.request().method() === "POST");
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await loginResponse;
}

test("@CORE-435 AC1 an unreachable API while online says 'service unavailable' with the code, not 'check your internet'", async ({ page }) => {
  test.setTimeout(90_000);
  await login(page);
  await page.route(PATIENT_LIST, (route) => route.abort("failed"));
  await page.goto("/patients");
  await expect(page.getByText("Service temporarily unavailable")).toBeVisible({ timeout: 45_000 });
  await expect(page.getByText("API-UNREACHABLE")).toBeVisible();
  await expect(page.getByText(/internet connection/i)).toHaveCount(0);
});

test("@CORE-435 AC2 @CORE-494 AC1 an offline browser still says to check the connection", async ({ page, context }) => {
  test.setTimeout(90_000);
  await login(page);
  await page.route(PATIENT_LIST, async (route) => {
    await context.setOffline(true);
    await route.abort("internetdisconnected");
  });
  await page.goto("/patients");
  // The offline bar and the state view both say it (CORE-494); the AC is about the state view.
  await expect(page.locator(".app-state-view__subtitle").getByText(/internet connection/i)).toBeVisible({ timeout: 45_000 });
  await expect(page.getByText("API-UNREACHABLE")).toHaveCount(0);
});
