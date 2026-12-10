import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/**
 * NEO-309: recents with pin, X clears before it closes, a centred empty state and three glow levels.
 * Real API and Postgres, no harness page. App logic: chromium only.
 */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");

async function openPalette(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.getByTestId("gs-trigger").click();
  await expect(page.getByRole("dialog")).toBeVisible();
}

test("@NEO-309 AC7 the X clears the typed text first and closes only when the input is empty", async ({ page }) => {
  await openPalette(page);
  const input = page.getByTestId("gs-input");
  await input.fill("ana");
  await page.getByTestId("gs-close").click();
  await expect(input).toHaveValue("");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByTestId("gs-close").click();
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("@NEO-309 AC8 a search with no hits shows a centred empty state and no loading text", async ({ page }) => {
  await openPalette(page);
  await page.getByTestId("gs-input").fill("zzzqqqxxx");
  const empty = page.getByTestId("gs-empty");
  await expect(empty).toBeVisible();
  await expect(page.getByRole("dialog")).not.toContainText("Searching");
  await expect(page.getByTestId("gs-empty-ai")).toBeVisible();
});

test("@NEO-309 AC9 the glow level follows the state: start, then search", async ({ page }) => {
  await openPalette(page);
  const panel = page.locator(".gs-panel");
  await expect(panel).toHaveClass(/gs-panel--start/);
  await page.getByTestId("gs-input").fill("zzzqqqxxx");
  await expect(panel).toHaveClass(/gs-panel--search/);
});

test("@NEO-309 AC3 a picked result shows up under Recent and can be pinned", async ({ page }) => {
  await openPalette(page);
  await page.getByTestId("gs-input").fill("an");
  // Only a patient, doctor or clinic hit is saved as a recent; page shortcuts are not.
  const first = page
    .locator(
      '[role="option"][data-testid^="gs-option-patient-"], [role="option"][data-testid^="gs-option-practitioner-"], [role="option"][data-testid^="gs-option-organization-"]',
    )
    .first();
  await expect(first).toBeVisible();
  await first.click();
  await page.getByTestId("gs-trigger").click();
  const pin = page.locator('[data-testid^="gs-pin-"]').first();
  await expect(pin).toBeVisible();
  await pin.click();
  await expect(pin).toHaveAttribute("aria-pressed", "true");
});

test("@CORE-434 AC1 no hits shows one Ask AI entry; hits show it apart from the results", async ({ page }) => {
  await openPalette(page);
  const input = page.getByTestId("gs-input");
  await input.fill("zzzqqqxxx");
  await expect(page.getByTestId("gs-empty-ai")).toBeVisible();
  await expect(page.getByTestId("gs-ai-entry")).toHaveCount(0);
  await input.fill("an");
  await expect(page.getByTestId("gs-ai-entry")).toBeVisible();
  await expect(page.getByTestId("gs-ai-sep")).toBeVisible();
});
