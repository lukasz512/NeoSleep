import { test, expect } from "@playwright/test";
import { E2E_PENDING_EMAIL, e2ePassword } from "./credentials";

test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");

test("@CORE-574 AC4 a user with a pending password change stays on that screen, also after a reload", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_PENDING_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/change-password");

  await page.goto("/patients");
  await page.waitForURL("**/change-password");
  await page.screenshot({ path: "test-results/core-574-change-password.png" });
});
