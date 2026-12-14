import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/**
 * CORE-492: what a user picks on the calendar and on the lists survives a reload,
 * against the real API and Postgres (no harness page, no stubbed /api).
 * App logic, not engine-dependent: chromium only.
 */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");
test.describe.configure({ mode: "serial" });

async function login(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 60_000 });
}

test("@CORE-492 AC2 the calendar view picked by the user is the one shown after a reload", async ({ page }) => {
  await login(page);
  await page.goto("/calendar");
  await page.getByTestId("calendar-view-day").click({ timeout: 20_000 });
  await expect(page.locator(".cal__body--day")).toBeVisible();
  // Writes to the device are debounced (300 ms): wait for it to land before reloading.
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).some((k) => k.endsWith(":view:calendar:type")))).toBe(true);

  await page.reload();
  await expect(page.locator(".cal__body--day")).toBeVisible({ timeout: 20_000 });
});

test("@CORE-492 AC3 the calendar kinds unticked by the user stay unticked after a reload", async ({ page }) => {
  // The kind filters live in the side panel, which only a phone width opens (from the toolbar).
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await page.goto("/calendar");
  await page.getByTestId("calendar-sidebar-toggle").click({ timeout: 20_000 });
  await page.getByTestId("calendar-filter-encounter").setChecked(false);
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).some((k) => k.endsWith(":view:calendar:kinds")))).toBe(true);

  await page.reload();
  await page.getByTestId("calendar-sidebar-toggle").click({ timeout: 20_000 });
  await expect(page.getByTestId("calendar-filter-encounter")).not.toBeChecked();
  await expect(page.getByTestId("calendar-filter-appointment")).toBeChecked();
});

test("@CORE-508 AC1 opening a day from the month grid keeps Month as the remembered view", async ({ page }) => {
  await login(page);
  await page.goto("/calendar");
  await page.getByTestId("calendar-view-month").click({ timeout: 20_000 });
  await expect.poll(() => page.evaluate(() => Object.entries(localStorage).some(([k, v]) => k.endsWith(":view:calendar:type") && v.includes("month")))).toBe(true);

  // The day popover re-renders while the month's items load: retry the whole open-a-day step.
  await expect(async () => {
    await page.getByTestId("calendar-day").nth(10).click();
    await page.getByTestId("calendar-list-open-day").click({ timeout: 3_000 });
    await expect(page.locator(".cal__body--day")).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 20_000 });

  await page.reload();
  await expect(page.locator(".cal__body--month")).toBeVisible({ timeout: 20_000 });
});
