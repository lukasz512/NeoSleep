import { test, expect } from "@playwright/test";
import { signInAsPatient } from "./patient-session";
import { ensureE2EPassword } from "./credentials";
void ensureE2EPassword;

/** NEO-348: log a night on the real API and Postgres. Story: docs/stories/neo-348-patient-app-progreso.md. */
test("@NEO-348 AC4 the patient logs a night in Progreso and sees it in the list", async ({ page, browserName }) => {
  await signInAsPatient(page, browserName);
  await page.goto("/p/progreso");
  await expect(page.getByTestId("patient-progress")).toBeVisible();
  await page.getByTestId("patient-night-calm").locator("input").fill("85");
  await page.getByTestId("patient-night-hours").locator("input").fill("7.5");
  await page.getByTestId("patient-night-save").click();
  await expect(page.getByTestId("patient-night-saved")).toBeVisible();
  await expect(page.getByTestId("patient-night-item").first()).toContainText("85% calm");
});
