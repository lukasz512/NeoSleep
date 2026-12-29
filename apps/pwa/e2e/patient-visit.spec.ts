import { test, expect } from "@playwright/test";
import { signInAsPatient } from "./patient-session";
// Marks this as a real-backend spec (needs globalSetup + API), so the pre-push repeat run leaves it to CI.
import { ensureE2EPassword } from "./credentials";
void ensureE2EPassword;

/**
 * NEO-336: the patient's shell, Inicio and Tu cita on the real API and Postgres, as the patient role (no harness page).
 * Story: docs/stories/neo-336-patient-app-shell-visit.md.
 */
test("@NEO-336 AC5 @NEO-336 AC6 the signed-in patient sees the tabs and Inicio greets them by name with a way to ask for a visit", async ({ page, browserName }) => {
  await signInAsPatient(page, browserName);
  await expect(page.getByTestId("patient-tabs")).toBeVisible();
  await expect(page.getByTestId("patient-greeting")).toContainText("Pablo");
  await expect(page.getByTestId("patient-next-visit")).toBeVisible();
  await page.getByTestId("patient-tab-visit").click();
  await page.waitForURL(/\/p\/cita/);
  await page.getByTestId("patient-tab-home").click();
  await page.waitForURL((url) => url.pathname === "/p");
});

test("@NEO-336 AC7 the patient picks times, sends the request and still sees it pending after a reload", async ({ page, browserName }) => {
  await signInAsPatient(page, browserName);
  await page.goto("/p/cita");
  const cancel = page.getByTestId("patient-request-cancel");
  // Wait for the loader to settle: either the form or a leftover pending request shows up.
  await expect(page.getByTestId("patient-request-form").or(cancel)).toBeVisible({ timeout: 15_000 });
  if (await cancel.isVisible()) await cancel.click();

  // Cancelling a leftover request is an API call plus a re-render: wait for it, not for the default 5 s.
  const form = page.getByTestId("patient-request-form");
  await expect(form).toBeVisible({ timeout: 15_000 });
  const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 11) + "10:00";
  await page.getByTestId("patient-slot-0").locator("input").fill(day(2));
  await page.getByTestId("patient-add-slot").click();
  await page.getByTestId("patient-slot-1").locator("input").fill(day(3));
  await page.getByTestId("patient-request-send").click();
  await expect(page.getByTestId("patient-request-pending")).toBeVisible();

  await page.reload();
  await expect(page.getByTestId("patient-request-pending")).toBeVisible();
  await page.getByTestId("patient-request-cancel").click();
  await expect(page.getByTestId("patient-request-form")).toBeVisible();
});
