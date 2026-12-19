import { test, expect, type Page } from "@playwright/test";
import { E2E_EMAIL, e2ePassword } from "./credentials";

/**
 * CORE-644: a rep signs in and starts on today's calendar (day view), not on the lead list.
 * Real API + Postgres: the seeded e2e user is a rep. The phone viewport is the case that matters.
 */
test.use({ viewport: { width: 390, height: 844 } });
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");

async function signIn(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("@CORE-644 AC1 @CORE-644 AC2 a rep lands on today's day view, also after a reload", async ({ page }) => {
  await signIn(page);
  await expect(page).toHaveURL(/\/calendar/);
  await expect(page.locator(".cal__body--day")).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(/\/calendar/);
  await expect(page.locator(".cal__body--day")).toBeVisible();
});

test("@CORE-644 AC3 Today returns the day view to today after paging away", async ({ page }) => {
  await signIn(page);
  await expect(page.locator(".cal__body--day")).toBeVisible();
  const title = await page.getByTestId("calendar-title").innerText();
  await page.getByTestId("calendar-next").click();
  await expect(page.getByTestId("calendar-title")).not.toHaveText(title);
  await page.getByTestId("calendar-today").click();
  await expect(page.getByTestId("calendar-title")).toHaveText(title);
  await expect(page.locator(".cal__body--day")).toBeVisible();
});
