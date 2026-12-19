import { test, expect } from "@playwright/test";
import { signInAsPatient } from "./patient-session";
import { ensureE2EPassword } from "./credentials";
void ensureE2EPassword;

/** NEO-337: the Más tab on the real API and Postgres, as the patient role. Story: docs/stories/neo-337-patient-app-more-tab.md. */
test("@NEO-337 AC1 @NEO-337 AC3 the patient opens Más from the tab bar and sees their own study, document and consent", async ({ page, browserName }) => {
  await signInAsPatient(page, browserName);
  await page.getByTestId("patient-tab-more").click();
  await expect(page).toHaveURL(/\/p\/mas$/);
  await expect(page.getByTestId("patient-study-item")).toHaveCount(1);
  await expect(page.getByTestId("patient-document-item")).toContainText("e2e-report.pdf");
  await expect(page.getByTestId("patient-consent-item")).toContainText("E2E treatment consent");
});
