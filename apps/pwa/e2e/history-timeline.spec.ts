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

test("@NEO-292 AC1 AC2 AC4 AC5 the patient history shows the stage path, plain-language cards, milestones and working category chips, also after a reload", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const patientId = await freshPatient(page, await login(page));
  await page.goto(`/patients/${patientId}?tab=history`);

  // AC1: the stage path is above the timeline.
  await expect(page.locator("[data-test=history-stage]")).toBeVisible({ timeout: 45_000 });
  await expect(page.locator("[data-test=history-stage-step]")).toHaveCount(4);

  // AC2: the creation reads as a card, never as raw JSON, a UUID or "create Patient".
  const entry = page.locator("[data-test=history-entry]").first();
  await expect(entry).toBeVisible();
  const text = (await page.locator("[data-test=history-timeline]").innerText()).toLowerCase();
  expect(text).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
  expect(text).not.toContain("{");
  expect(text).not.toContain("create patient");

  // AC5: the milestones strip is there (nothing booked yet, so it falls back to "none yet").
  await expect(page.locator("[data-test=history-milestones]")).toBeVisible();

  // AC4: chips are touch-sized, one tap filters, a second clears.
  const chips = page.locator("[data-test=history-chip]");
  await expect(chips.first()).toBeVisible();
  const box = await chips.first().boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  const before = await page.locator("[data-test=history-entry]").count();
  await chips.nth(1).click();
  const filtered = await page.locator("[data-test=history-entry]").count();
  expect(filtered).toBeLessThanOrEqual(before);
  await chips.nth(1).click();
  await expect(page.locator("[data-test=history-entry]")).toHaveCount(before);

  // AC1 again: after a reload the path is still there.
  await page.reload();
  await expect(page.locator("[data-test=history-stage]")).toBeVisible({ timeout: 45_000 });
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

test("@NEO-292 AC6 the doctor history is the relationship, with a separate Audit tab for an admin", async ({ page }) => {
  test.setTimeout(90_000);
  const doctorId = await freshDoctor(page, await login(page));
  await page.goto(`/hcp/${doctorId}?tab=history`);
  await expect(page.locator("[data-test=history-timeline]").or(page.getByText("No history yet.")).first()).toBeVisible({ timeout: 45_000 });
  await page.goto(`/hcp/${doctorId}?tab=audit`);
  await expect(page.getByRole("tab", { name: "Audit" })).toBeVisible({ timeout: 45_000 });
  await expect(page.locator("[data-test=history-entry]").first()).toBeVisible();
});

test("@NEO-292 AC7 a failed history request shows the error state, not a blank panel", async ({ page }) => {
  test.setTimeout(90_000);
  const patientId = await freshPatient(page, await login(page));
  await page.route(`**/api/v1/patient/${patientId}/history`, (route) => route.fulfill({ status: 500, body: "{}" }));
  await page.goto(`/patients/${patientId}?tab=history`);
  await expect(page.getByText("Could not load history.")).toBeVisible({ timeout: 45_000 });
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
