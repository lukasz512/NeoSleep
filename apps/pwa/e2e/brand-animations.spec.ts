import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/** CORE-545: loading, empty and success animations. Real API and Postgres. Chromium only. */
test.skip(({ browserName }) => browserName !== "chromium", "CSS animations, not browser-engine-dependent");

async function signIn(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

const animationOf = (page: Page, selector: string, pseudo?: string) =>
  page.locator(selector).first().evaluate((el, p) => getComputedStyle(el, p ?? undefined).animationName, pseudo ?? null);

const RESULTLESS = ".app-entity-list__no-results-icon-wrap";

async function openEmptyList(page: Page): Promise<void> {
  await page.goto("/patients?q=zzz-nobody-545");
  const search = page.getByRole("searchbox", { name: /search/i }).first();
  await search.fill("zzz-nobody-545");
  await expect(page.locator(RESULTLESS)).toBeVisible();
}

async function addNote(page: Page): Promise<void> {
  await page.goto(`/patients/${process.env.E2E_PATIENT_ID}`);
  await page.getByRole("tab", { name: /notes/i }).click();
  await page.locator(".note-composer textarea").first().fill("CORE-545 animation check");
  await page.locator(".note-composer__submit").first().click();
  await expect(page.locator(".notif-toast--success")).toBeVisible();
}

test("@CORE-545 AC1 a loading screen shows the turning ring", async ({ page }) => {
  await signIn(page);
  await page.route("**/api/v1/document-content", async (route) => {
    await new Promise((r) => setTimeout(r, 3000));
    await route.continue();
  });
  await page.goto("/documents");
  await expect(page.locator(".app-spinner").first()).toBeVisible();
  expect(await animationOf(page, ".app-spinner")).toContain("app-spinner-turn");
});

test("@CORE-545 AC2 an empty list rings its icon", async ({ page }) => {
  await signIn(page);
  await openEmptyList(page);
  expect(await animationOf(page, RESULTLESS, "::after")).toContain("app-empty-ring");
  // A list with nothing in it at all (the admin has filed no reports).
  await page.goto("/my-reports");
  expect(await animationOf(page, ".app-empty-state .app-state-view__icon", "::after")).toContain("app-empty-ring");
});

test("@CORE-545 AC3 saving a note draws the success check", async ({ page }) => {
  await signIn(page);
  await addNote(page);
  expect(await animationOf(page, ".notif-toast--success .notif-toast__badge")).toContain("notif-success-pop");
  expect(await animationOf(page, ".notif-toast--success .notif-toast__badge", "::after")).toContain("notif-success-ripple");
});

test("@CORE-545 AC4 reduced motion keeps every mark still", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signIn(page);
  await openEmptyList(page);
  expect(await animationOf(page, RESULTLESS, "::after")).toBe("none");
  await addNote(page);
  expect(await animationOf(page, ".notif-toast--success .notif-toast__badge")).toBe("none");
});
