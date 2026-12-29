import { test, expect, type Page } from "@playwright/test";
import { APP_STORAGE_KEYS } from "../src/config/storageKeys";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";
import { signInAsPatient } from "./patient-session";

/**
 * NEO-338: the clinic answers the patient's visit request, on the real API and Postgres (no harness page).
 * Story: docs/stories/neo-338-patient-app-confirm-visit.md. App logic, not engine-dependent: chromium only.
 */
// Both tests use the one invited patient, who can hold a single pending request.
test.describe.configure({ mode: "serial" });
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");

async function staffLogin(page: Page): Promise<string> {
  const response = await page.request.post("/api/v1/auth/login", { data: { email: E2E_ADMIN_EMAIL, password: e2ePassword() } });
  expect(response.ok(), await response.text()).toBeTruthy();
  const session = (await response.json()) as { token: string; refresh_token: string };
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

/** The signed-in invite patient is a per-browser one, so find their card through their pending request. */
async function openPatientCard(page: Page, token: string, browserName: string): Promise<void> {
  const res = await page.request.get("/api/v1/appointment-requests?status=pending", { headers: { Authorization: `Bearer ${token}` } });
  expect(res.ok()).toBeTruthy();
  const mine = ((await res.json()) as { patient_id: string; patient_name: string }[]).find((r) => r.patient_name.includes(`E2E ${browserName}`));
  expect(mine, "the patient's pending request is listed for the clinic").toBeTruthy();
  await page.goto(`/patients/${mine!.patient_id}`);
}

/** A far-future, run-unique local time, so retries and repeats never collide on the same doctor slot. */
function uniqueSlot(offset: number): string {
  const day = 800 + Math.floor(Math.random() * 3000) + offset;
  return new Date(Date.UTC(2027, 0, 1) + day * 86_400_000).toISOString().slice(0, 11) + "10:00";
}

async function ask(page: Page, slots: string[]): Promise<void> {
  await page.goto("/p/cita");
  await page.waitForLoadState("networkidle");
  const cancel = page.getByTestId("patient-request-cancel");
  if (await cancel.isVisible({ timeout: 3000 }).catch(() => false)) await cancel.click();
  await expect(page.getByTestId("patient-request-form")).toBeVisible();
  await page.getByTestId("patient-slot-0").locator("input").fill(slots[0]!);
  if (slots[1]) {
    await page.getByTestId("patient-add-slot").click();
    await page.getByTestId("patient-slot-1").locator("input").fill(slots[1]);
  }
  await page.getByTestId("patient-request-send").click();
  await expect(page.getByTestId("patient-request-pending")).toBeVisible();
}

test("@NEO-338 AC6 @NEO-338 AC7 the clinic confirms one time on the patient card and the patient sees the visit after a reload", async ({ page, browser, browserName }) => {
  await signInAsPatient(page, browserName);
  await ask(page, [uniqueSlot(0), uniqueSlot(1)]);

  const staff = await browser.newContext();
  const staffPage = await staff.newPage();
  const token = await staffLogin(staffPage);
  await openPatientCard(staffPage, token, browserName);
  const confirm = staffPage.getByTestId("visit-request-confirm").first();
  await expect(confirm).toBeVisible();
  await confirm.click();
  await expect(staffPage.getByTestId("visit-requests")).toBeHidden();
  await staff.close();

  await page.goto("/p/cita");
  await page.reload();
  await expect(page.getByTestId("patient-visit-item").first()).toBeVisible();
  await expect(page.getByTestId("patient-request-pending")).toBeHidden();
});

test("@NEO-338 AC4 @NEO-338 AC7 a declined request tells the patient to ask again, also after a reload", async ({ page, browser, browserName }) => {
  await signInAsPatient(page, browserName);
  await ask(page, [uniqueSlot(5)]);

  const staff = await browser.newContext();
  const staffPage = await staff.newPage();
  const token = await staffLogin(staffPage);
  await openPatientCard(staffPage, token, browserName);
  await staffPage.getByTestId("visit-request-decline").first().click();
  await expect(staffPage.getByTestId("visit-requests")).toBeHidden();
  await staff.close();

  await page.goto("/p/cita");
  await page.reload();
  // The list loads after the reload; give the request round-trip room on a loaded CI runner (the assertion itself is unchanged).
  await expect(page.getByTestId("patient-request-declined")).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("patient-request-form")).toBeVisible();
});

test("@NEO-344 AC1 the patient card shows the app invite status and a send button (no mail provider in e2e: the send reports an error)", async ({ page }) => {
  await staffLogin(page);
  await page.goto(`/patients/${process.env.E2E_PATIENT_ID}`);
  await expect(page.getByTestId("app-invite")).toBeVisible();
  await expect(page.getByTestId("app-invite-status")).toBeVisible();
  await page.getByTestId("app-invite-send").click();
  await expect(page.getByRole("alert").filter({ hasText: "Could not send the invite" })).toBeVisible();
});
