import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/**
 * NEO-292: the modern history timeline against the real API and Postgres — no harness page,
 * no stubbed /api. Each test creates its own patient and doctor through the API (repeat-safe).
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

async function freshDoctor(page: Page, token: string): Promise<string> {
  const created = await page.request.post("/api/v1/practitioner", {
    data: {
      first_name: "Iris",
      last_name: "E2E History Doctor",
      email: `e2e-history-doc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@neosleepcare.com`,
      phone: "+52 55 0000 0003",
      country_code: "MX",
    },
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(created.status(), await created.text()).toBe(201);
  return ((await created.json()) as { id: string }).id;
}

test("@NEO-292 AC1 AC2 AC4 AC5 the patient history is a day-grouped list with a one-line summary, no stage bar, no chips, also after a reload", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const patientId = await freshPatient(page, await login(page));
  await page.goto(`/patients/${patientId}?tab=history`);

  await expect(page.locator("[data-test=history-timeline]")).toBeVisible({ timeout: 45_000 });
  // AC1: the stage bar and the category chips are gone.
  await expect(page.locator("[data-test=history-stage]")).toHaveCount(0);
  await expect(page.locator("[data-test=history-chip]")).toHaveCount(0);

  // AC2: the creation reads as a plain sentence, never as raw JSON, a UUID or "create Patient".
  await expect(page.locator("[data-test=history-entry]").first()).toBeVisible();
  const text = (await page.locator("[data-test=history-timeline]").innerText()).toLowerCase();
  expect(text).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
  expect(text).not.toContain("{");
  expect(text).not.toContain("create patient");

  // AC4: entries are grouped by day.
  await expect(page.locator("[data-test=history-timeline] section").first()).toBeVisible();

  // AC5: the last-to-next visit journey (nothing booked yet, so both stops fall back to "None yet").
  const summary = page.locator("[data-test=history-summary]");
  await expect(summary).toHaveCount(1);
  await expect(summary).toContainText("Last visit");
  await expect(summary).toContainText("Next step");

  await page.reload();
  await expect(page.locator("[data-test=history-summary]")).toBeVisible({ timeout: 45_000 });
});

test("@NEO-292 AC3 an admin expands what exactly changed and sees the record and audit reference", async ({ page }) => {
  test.setTimeout(90_000);
  const patientId = await freshPatient(page, await login(page));
  await page.goto(`/patients/${patientId}?tab=history`);
  const toggle = page.locator("[data-test=history-toggle]").first();
  await expect(toggle).toBeVisible({ timeout: 45_000 });
  await toggle.click();
  const details = page.locator("[data-test=history-details]").first();
  await expect(details).toBeVisible();
  await expect(details.locator("dt")).not.toHaveCount(0);
});

test("@NEO-292 AC6 the doctor history is one list; an admin can reveal technical changes, and there is no Audit tab", async ({ page }) => {
  test.setTimeout(90_000);
  const doctorId = await freshDoctor(page, await login(page));
  await page.goto(`/hcp/${doctorId}?tab=history`);
  await expect(page.locator("[data-test=history-timeline]").or(page.getByText("No history yet.")).first()).toBeVisible({ timeout: 45_000 });
  await expect(page.getByRole("tab", { name: "Audit" })).toHaveCount(0);
  const filter = page.locator("[data-test=history-audit-filter] input");
  await expect(filter).toBeVisible();
  await filter.check();
  await expect(page.locator("[data-test=history-entry]").first()).toBeVisible();
});

test("@NEO-292 AC8 dates follow the language of the user", async ({ page }) => {
  test.setTimeout(90_000);
  const patientId = await freshPatient(page, await login(page));
  await page.goto(`/patients/${patientId}?tab=history`);
  const entry = page.locator("[data-test=history-entry]").first();
  await expect(entry).toBeVisible({ timeout: 45_000 });
  // The English UI shows the year as digits next to a month name or number, never an ISO timestamp.
  expect(await entry.innerText()).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
});
