import { test, expect } from "@playwright/test";
import { signInAsPatient } from "./patient-session";
import { ensureE2EPassword } from "./credentials";
void ensureE2EPassword;

/** NEO-347: the Tareas tab on the real API and Postgres. Story: docs/stories/neo-347-patient-app-tareas.md. */
test("@NEO-347 AC4 the patient opens Tareas, sees a pending form and starts it into the clinic questionnaire flow", async ({ page, browserName }) => {
  await signInAsPatient(page, browserName);
  await page.getByTestId("patient-tab-tasks").click();
  await expect(page).toHaveURL(/\/p\/tareas$/);
  const items = page.getByTestId("patient-task-item");
  await expect(items.first()).toBeVisible();
  await items.first().getByTestId("patient-task-start").click();
  await expect(page).toHaveURL(/\/q#/);
});
