import { test, expect } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/** CORE-673: with no transcription configured (the e2e server has no key) the mic is hidden and typing still works end to end. */
test.skip(({ browserName }) => browserName !== "chromium", "data-path check, one browser is enough");
test.use({ viewport: { width: 390, height: 844 } });

test("@CORE-673 AC1 AC3 without transcription the mic is hidden and a typed note still becomes a ticket after a reload", async ({ page }) => {
  const typed = `E2E typed note ${Date.now()} the sheet will not close`;
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto("/platform/board");
  await expect(page.getByTestId("work-board-list")).toBeVisible({ timeout: 20_000 });
  await page.keyboard.press("n");
  await expect(page.getByTestId("work-item-note")).toBeVisible();
  await expect(page.getByTestId("work-item-mic")).toHaveCount(0);
  await page.getByTestId("work-item-note").locator("textarea").first().fill(typed);
  await page.getByTestId("work-item-draft").click();
  await expect(page.getByTestId("work-item-title").locator("textarea").first()).toHaveValue(typed.slice(0, 80));
  const created = page.waitForResponse((r) => r.url().endsWith("/api/v1/platform/work/items") && r.request().method() === "POST");
  await page.getByTestId("work-item-save").click();
  const {
    item: { key },
  } = (await (await created).json()) as { item: { key: string } };
  await page.reload();
  await expect(page.getByTestId(`work-card-${key}`)).toBeVisible({ timeout: 20_000 });
});
