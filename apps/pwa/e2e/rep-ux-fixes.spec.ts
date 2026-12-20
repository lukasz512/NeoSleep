import { test, expect, type Locator, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, E2E_EMAIL, e2ePassword } from "./credentials";

/** CORE-572: what a rep's review found, on the real API and Postgres. App logic only: chromium. */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");
test.describe.configure({ mode: "serial" });
test.use({ viewport: { width: 390, height: 640 } });

function patientId(): string {
  const id = process.env.E2E_PATIENT_ID;
  if (!id) throw new Error("E2E_PATIENT_ID is unset — globalSetup did not seed the patient");
  return id;
}

/** Signs in and returns the headers the app's own API calls carry. */
async function login(page: Page, email: string): Promise<{ Authorization: string }> {
  const loginResponse = page.waitForResponse((r) => r.url().endsWith("/api/v1/auth/login") && r.request().method() === "POST");
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  const { token } = (await (await loginResponse).json()) as { token: string };
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 60_000 });
  return { Authorization: `Bearer ${token}` };
}

/** Alpha of the computed background colour; "rgb(…)" without one is opaque. */
const backgroundAlpha = (el: Locator) =>
  el.evaluate((node) => {
    const parts = getComputedStyle(node).backgroundColor.match(/[\d.]+%?/g) ?? [];
    return parts.length > 3 ? Number(parts[3]) : 1;
  });

async function scrollDown(page: Page): Promise<void> {
  await page.evaluate(() => {
    document.body.style.minHeight = "3000px";
    window.scrollTo(0, 1200);
  });
}

test("@CORE-572 AC1 AC2 the patient card's pinned header is opaque and the list's is a near-solid feathered tint on a phone", async ({ page }) => {
  await login(page, E2E_ADMIN_EMAIL);
  await page.goto(`/patients/${patientId()}`);
  await expect(page.getByTestId("summary-strip")).toBeVisible();
  await scrollDown(page);
  await expect.poll(() => backgroundAlpha(page.locator(".record-toolbar-bg").first())).toBe(1);

  await page.goto("/patients");
  const header = page.locator(".layout-main__inner > .layout-page-header").first();
  await expect(header).toBeVisible();
  await scrollDown(page);
  // CORE-663: scrolled, the list header is a glass card whose fill is mostly solid, so rows under it stay unreadable.
  await expect
    .poll(() =>
      header.evaluate((el) => {
        const cs = getComputedStyle(el, "::after");
        const m = /rgba?\(([^)]*)\)/.exec(cs.backgroundColor);
        const parts = (m?.[1] ?? "").split(/[ ,/]+/).filter(Boolean);
        return (parts.length > 3 ? Number(parts[3]) : 1) * Number(cs.opacity);
      }),
    )
    .toBeGreaterThanOrEqual(0.85);
});

test("@CORE-572 AC3 AC4 an impossible AHI is refused; a saved one is shown with its study date", async ({ page }) => {
  const headers = await login(page, E2E_ADMIN_EMAIL);
  const refused = await page.request.post("/api/v1/sleep-study", { headers, data: { patient_id: patientId(), study_date: "2026-09-12", ahi_score: -1 } });
  expect(refused.status()).toBe(400);
  expect(await refused.text()).toContain("ahi_score");
  const saved = await page.request.post("/api/v1/sleep-study", { headers, data: { patient_id: patientId(), study_date: "2026-09-12", ahi_score: 17 } });
  expect(saved.status()).toBe(201);

  await page.goto(`/patients/${patientId()}`);
  await page.getByRole("tab", { name: "History" }).click();
  await expect(page.locator("[data-test='history-ahi']")).toContainText("2026");
});

test("@CORE-572 AC5 AC6 a past visit reads Awaiting outcome and is closed from the list", async ({ page }) => {
  const headers = await login(page, E2E_ADMIN_EMAIL);
  const start = new Date(Date.now() - 2 * 24 * 3600 * 1000);
  const booked = await page.request.post("/api/v1/appointments", {
    headers,
    data: {
      patient_id: patientId(),
      practitioner_id: process.env.E2E_PRACTITIONER_ID,
      start_at: start.toISOString(),
      duration_minutes: 30,
      grant_access: true,
    },
  });
  expect(booked.status()).toBe(201);
  const { id } = (await booked.json()) as { id: string };
  try {
    await page.goto(`/patients/${patientId()}`);
    const visits = page.getByTestId("patient-visits");
    const row = visits.locator(`[data-id="${id}"]`);
    await expect(visits.getByTestId("visits-past")).toBeVisible();
    await expect(row.getByTestId("calendar-row-status")).toHaveText("Awaiting outcome");
    await visits.locator(`[data-resolve="${id}"]`).getByTestId("visit-happened").click();
    await expect(row.getByTestId("calendar-row-status")).toHaveText("Completed");
    await page.reload();
    await expect(row.getByTestId("calendar-row-status")).toHaveText("Completed");
  } finally {
    await page.request.delete(`/api/v1/appointments/${id}`, { headers });
  }
});

test("@CORE-572 AC6 a rep closes a past visit that someone else booked", async ({ page }) => {
  const admin = await login(page, E2E_ADMIN_EMAIL);
  const booked = await page.request.post("/api/v1/appointments", {
    headers: admin,
    data: {
      patient_id: patientId(),
      practitioner_id: process.env.E2E_PRACTITIONER_ID,
      start_at: new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString(),
      duration_minutes: 30,
      grant_access: true,
    },
  });
  expect(booked.status()).toBe(201);
  const { id } = (await booked.json()) as { id: string };
  try {
    await page.context().clearCookies();
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await login(page, E2E_EMAIL);
    await page.goto(`/patients/${patientId()}`);
    const visits = page.getByTestId("patient-visits");
    await visits.locator(`[data-resolve="${id}"]`).getByTestId("visit-no-show").click();
    await expect(visits.locator(`[data-resolve="${id}"]`)).toHaveCount(0);
  } finally {
    await page.request.delete(`/api/v1/appointments/${id}`, { headers: admin });
  }
});

test("@CORE-572 AC7 a rep reads in full what the patient still owes, in the list and on the card", async ({ page }) => {
  await login(page, E2E_EMAIL);
  await page.goto("/patients");
  await expect(page.getByTestId("card-missing").first()).toContainText("Informed Consent");
  await page.goto(`/patients/${patientId()}`);
  await page.getByRole("tab", { name: "Next step" }).click();
  await expect(page.getByTestId("next-step-missing")).toContainText("Informed Consent");
});
