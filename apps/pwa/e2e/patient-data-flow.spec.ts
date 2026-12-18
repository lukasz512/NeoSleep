import { test, expect, type Page } from "@playwright/test";
import { APP_STORAGE_KEYS } from "../src/config/storageKeys";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/**
 * CORE-181: the patient card's data layer against the real API and Postgres — no
 * harness page, no stubbed /api. The admin, doctor and patient are seeded by
 * apps/api/scripts/seed-e2e-user.ts (global-setup hands over the ids). A save has
 * to show on every screen that holds the same data, without F5 and after one.
 * App logic, not engine-dependent: chromium only.
 */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");
test.describe.configure({ mode: "serial" });

function patientId(): string {
  const id = process.env.E2E_PATIENT_ID;
  if (!id) throw new Error("E2E_PATIENT_ID is unset — globalSetup did not seed the patient");
  return id;
}

/**
 * Signs in through the API and hands the app its refresh token, so the first page the test opens is the one it
 * tests. The sign-in form is auth.spec.ts's job; loading it and the landing page here cost about a third of the
 * 30 s budget on a CI runner. Returns the access token for direct API calls.
 */
async function login(page: Page): Promise<string> {
  const response = await page.request.post("/api/v1/auth/login", { data: { email: E2E_ADMIN_EMAIL, password: e2ePassword() } });
  expect(response.ok(), await response.text()).toBeTruthy();
  const session = (await response.json()) as { token: string; refresh_token: string };
  // Once only: the app rotates the token, and a reload must keep the rotated one.
  await page.addInitScript(
    ([key, value]) => {
      if (sessionStorage.getItem("e2e-signed-in")) return;
      sessionStorage.setItem("e2e-signed-in", "1");
      localStorage.setItem(key, value);
    },
    [APP_STORAGE_KEYS.refreshToken, session.refresh_token],
  );
  return session.token;
}

// The seeded doctor can hold one visit per slot, so a visit left behind turns every retry and repeat into a 409.
// afterEach, not `finally`: it still gets its own time when the test itself ran out.
let booked: { id: string; token: string } | null = null;
test.afterEach(async ({ page }) => {
  if (!booked) return;
  const { id, token } = booked;
  booked = null;
  const response = await page.request.delete(`/api/v1/appointments/${id}`, { headers: { Authorization: `Bearer ${token}` } });
  expect(response.status(), await response.text()).toBe(200);
});

test("@CORE-181 AC1 a visit booked on the patient card shows on the card at once, after a reload and in the calendar", async ({ page }) => {
  const token = await login(page);
  await page.goto(`/patients/${patientId()}`);
  await page.getByTestId("patient-book-appointment").click();

  const created = page.waitForResponse((r) => r.url().endsWith("/api/v1/appointments") && r.request().method() === "POST");
  await page.getByTestId("appointment-submit").click();
  const response = await created;
  expect(response.status()).toBe(201);
  const appointment = (await response.json()) as { id: string };

  booked = { id: appointment.id, token };

  // Same screen, no reload: the next-visit tile and the visits list both follow.
  await expect(page.getByTestId("tile-appointment")).toBeVisible();
  await expect(page.getByTestId("patient-visits").locator(`[data-id="${appointment.id}"]`)).toBeVisible();

  await page.reload();
  await expect(page.getByTestId("tile-appointment")).toBeVisible();

  // The calendar holds the same visit.
  await page.goto(`/calendar?appointment=${appointment.id}`);
  // First visit to /calendar in this run: the dev server compiles the grid components on demand,
  // which on a CI runner takes longer than the default 5 s (the booking itself had succeeded).
  await expect(page.getByTestId("appointment-status")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("dialog")).toContainText("Eva E2E Doctor");
  await expect(page.getByRole("dialog")).toContainText("Pablo");
});

test("@CORE-181 AC2 renaming the patient on the card shows the new name in the header and in the patient list without F5", async ({ page }) => {
  // Lists show the first surname only (MX naming), so the unique part goes first.
  const surname = `Zed${Date.now().toString(36)}`;
  const lastName = `${surname} Patient`;
  await login(page);
  await page.goto(`/patients/${patientId()}`);
  await page.getByRole("button", { name: "Edit" }).click();
  const field = page.getByLabel("Last name", { exact: true });
  await field.fill(lastName);
  await page.getByRole("button", { name: "Save", exact: true }).click();

  await expect(page.getByText("Patient updated successfully")).toBeVisible();
  await expect(page.getByRole("heading", { name: new RegExp(lastName) })).toBeVisible();

  // In-app navigation, not a reload: the list shows what the card saved.
  await page.getByRole("link", { name: /patients/i }).first().click();
  await page.waitForURL("**/patients");
  await expect(page.getByRole("row", { name: new RegExp(`Pablo ${surname}`) })).toBeVisible();
});

test("@CORE-335 AC1 the mail language control in the appointment dialog is a full-width 48px row like the Date field", async ({ page }) => {
  await login(page);
  await page.goto(`/patients/${patientId()}`);
  await page.getByTestId("patient-book-appointment").click();

  const language = page.getByTestId("email-language");
  await expect(language).toBeVisible();
  // The dialog scales in. Measure every control in ONE frame (one evaluate) and only once the scale has settled at 1,
  // otherwise each box is read at a different moment of the animation and the widths differ by a few px.
  const measure = () =>
    page.evaluate(() => {
      const rect = (selector: string) => {
        const el = document.querySelector(selector);
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { y: b.y, width: b.width, height: b.height };
      };
      return {
        lang: rect('[data-testid="email-language"]'),
        length: rect('[data-testid="appointment-duration"] .v-field'),
        date: rect('[data-testid="appointment-start"]'),
      };
    });
  await expect.poll(async () => Math.abs(((await measure()).lang?.height ?? 0) - 48), { timeout: 5000 }).toBeLessThanOrEqual(0.05);
  const { lang, length, date } = await measure();
  if (!lang || !length || !date) throw new Error("controls not laid out");
  // Same height as the Length select field, same width (full row), stacked (no col-6 split).
  expect(Math.abs(lang.height - length.height)).toBeLessThanOrEqual(1);
  expect(Math.abs(lang.width - length.width)).toBeLessThanOrEqual(1);
  expect(date.width).toBeLessThanOrEqual(lang.width + 1);
  expect(lang.y).toBeGreaterThan(length.y + length.height - 1);
});
