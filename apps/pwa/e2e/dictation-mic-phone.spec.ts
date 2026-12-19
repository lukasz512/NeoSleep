import { test, expect } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/** CORE-673: the New item dialog leads with a centered mic at phone width. Real API; only the voice status is switched on. */
test.skip(({ browserName }) => browserName !== "chromium", "layout check, one browser is enough");
test.use({ viewport: { width: 390, height: 844 } });

test("@CORE-673 AC4 the mic sits centered in a glass panel above the note box", async ({ page }) => {
  await page.route("**/api/v1/voice/status", (route) => route.fulfill({ json: { enabled: true } }));
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto("/platform/board");
  await expect(page.getByTestId("work-board-list")).toBeVisible({ timeout: 20_000 });
  await page.keyboard.press("n");
  const mic = page.getByTestId("work-item-mic");
  await expect(mic).toBeVisible();
  const box = page.getByTestId("work-item-note-box");
  const [m, b] = await Promise.all([mic.boundingBox(), box.boundingBox()]);
  expect(Math.abs(m!.x + m!.width / 2 - (b!.x + b!.width / 2))).toBeLessThan(2);
  expect(m!.width).toBeGreaterThanOrEqual(80);
  expect(await box.evaluate((el) => getComputedStyle(el).backdropFilter)).toContain("blur");
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "../../docs/worker-screenshots/CORE-673/after-390-new-item.png" });
});
