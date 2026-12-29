import { test, expect } from "@playwright/test";
import { signInAsPatient } from "./patient-session";
import { ensureE2EPassword } from "./credentials";
void ensureE2EPassword;

/** CORE-771: the patient design kit on the real app. Story: docs/stories/core-771-patient-design-kit.md. */
test("@CORE-771 AC3 a patient tab shows the sky and glass cards", async ({ page, browserName }) => {
  await signInAsPatient(page, browserName);
  await page.goto("/p/progreso");
  await expect(page.getByTestId("patient-sky")).toBeAttached();
  await expect(page.getByTestId("patient-progress")).toBeVisible();
  await expect(page.getByTestId("glass-card").first().or(page.locator(".pk-card").first())).toBeVisible();
});

test("@CORE-771 AC4 the splash logo does not stay in the middle of a patient tab", async ({ page, browserName }) => {
  await signInAsPatient(page, browserName);
  await page.goto("/p/progreso");
  await expect(page.getByTestId("patient-progress")).toBeVisible();
  await expect(page.locator("#neo-flying-logo")).toHaveCount(0, { timeout: 10000 });
});

