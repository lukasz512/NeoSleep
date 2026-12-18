import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/** CORE-545: the loading ring (and CORE-566: screen skeletons). Requests are only delayed, never faked. Real API and Postgres. Chromium only. */
test.skip(({ browserName }) => browserName !== "chromium", "CSS animations, not browser-engine-dependent");

async function signIn(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
}

const animationOf = (page: Page, selector: string, pseudo?: string) =>
  page.locator(selector).first().evaluate((el, p) => getComputedStyle(el, p ?? undefined).animationName, pseudo ?? null);

// Screens load with a skeleton since CORE-566; the ring is what a busy button shows.
test("@CORE-545 AC1 a busy button shows the turning ring", async ({ page }) => {
  await signIn(page);
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto(`/patients/${process.env.E2E_PATIENT_ID}`);
  await page.getByRole("tab", { name: /notes/i }).click();
  await page.locator(".note-composer textarea").first().fill("CORE-545 ring check");
  await page.route("**/api/v1/**", async (route) => {
    if (route.request().method() === "POST") await new Promise((r) => setTimeout(r, 3000));
    await route.continue();
  });
  await page.locator(".note-composer__submit").first().click();
  const ring = ".note-composer__submit .app-spinner";
  await expect(page.locator(ring)).toBeVisible();
  expect(await animationOf(page, ring)).toContain("app-spinner-turn");
});

test("@CORE-566 AC6 a loading page shows the skeleton, not a spinner", async ({ page }) => {
  await signIn(page);
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.route("**/api/v1/document-content", async (route) => {
    await new Promise((r) => setTimeout(r, 3000));
    await route.continue();
  });
  await page.goto("/documents");
  await expect(page.locator(".app-loading-state.app-skeleton-lines--shown")).toBeVisible();
  await expect(page.locator(".app-spinner")).toHaveCount(0);
});
