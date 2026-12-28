import { test, expect } from "@playwright/test";
import { signInAsPatient } from "./patient-session";
import { ensureE2EPassword } from "./credentials";
void ensureE2EPassword;

/** NEO-346: the Avisos tab on the real API and Postgres, as the patient role. Story: docs/stories/neo-346-patient-app-avisos.md. */
test("@NEO-346 AC3 @NEO-346 AC4 the patient opens Avisos, sees the unread badge, marks the notice read and the badge goes", async ({ page, browserName }) => {
  await signInAsPatient(page, browserName);
  await expect(page.getByTestId("patient-tab-badge-notices")).toBeVisible();
  await page.getByTestId("patient-tab-notices").click();
  await expect(page).toHaveURL(/\/p\/avisos$/);
  const item = page.getByTestId("patient-notice-item").filter({ hasText: "E2E notice" });
  await expect(item).toBeVisible();
  await expect(item.getByTestId("patient-notice-unread")).toBeVisible();
  await item.getByTestId("patient-notice-read").click();
  await expect(item.getByTestId("patient-notice-unread")).toHaveCount(0);
  await expect(page.getByTestId("patient-tab-badge-notices")).toHaveCount(0);
});
