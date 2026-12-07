import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/**
 * NEO-292: the history error state. The history request is stubbed to fail, so this lives apart from the real-backend spec.
 * Mobile viewport, because the history is mobile-first. App logic, not engine-dependent: chromium only.
 */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");
test.describe.configure({ mode: "serial" });
test.use({ viewport: { width: 390, height: 844 } });

async function login(page: Page): Promise<string> {
  const loginResponse = page.waitForResponse((r) => r.url().endsWith("/api/v1/auth/login") && r.request().method() === "POST");
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  const { token } = (await (await loginResponse).json()) as { token: string };
  return token;
}

async function freshPatient(page: Page, token: string): Promise<string> {
  const created = await page.request.post("/api/v1/patient", {
    data: {
      first_name: "Hana",
      last_name: "E2E History",
      gender: "female",
      date_of_birth: "1985-04-12",
      email: `e2e-history-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@neosleepcare.com`,
      phone: "+52 55 0000 0002",
      country_code: "MX",
    },
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(created.status(), await created.text()).toBe(201);
  return ((await created.json()) as { id: string }).id;
}

test("@NEO-292 AC7 a failed history request shows the error state, not a blank panel", async ({ page }) => {
  test.setTimeout(90_000);
  const patientId = await freshPatient(page, await login(page));
  await page.route(`**/api/v1/patient/${patientId}/history`, (route) => route.fulfill({ status: 500, body: "{}" }));
  await page.goto(`/patients/${patientId}?tab=history`);
  await expect(page.getByText("Could not load history.")).toBeVisible({ timeout: 45_000 });
});
