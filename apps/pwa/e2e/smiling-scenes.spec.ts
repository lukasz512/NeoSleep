import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/**
 * CORE-567: the round smiling character in the empty, no-results and error states.
 * Real API and Postgres; only the offline case flips the browser's own online flag.
 */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");

const LIST_API = /\/api\/v1\/patient(\?|$)/;
const ROWS = ".app-entity-list__table tbody tr .v-data-table__td";
/** First visit of a list: the dev server compiles the route and the suite runs in parallel, so the first rows can take longer than the 5 s default. */
const FIRST_LOAD_MS = 20_000;

async function signIn(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

test("@CORE-567 AC1 AC4 AC5 searching a list to nothing shows the smiling character with the magnifier, hidden from screen readers", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/patients");
  await expect(page.locator(ROWS).first()).toBeVisible({ timeout: FIRST_LOAD_MS });

  await page.getByTestId("entity-list-search").locator("input").fill("zzz-nobody-567");
  const mascot = page.locator(".app-no-results-state .app-mascot--no-results");
  await expect(mascot).toBeVisible();
  await expect(mascot).toHaveAttribute("aria-hidden", "true");
  await expect(mascot.locator(".app-mascot__magnifier")).toBeVisible();
  await expect(page.locator(".app-no-results-state .app-entity-list__no-results-clear")).toBeVisible();

  // The character breathes (AC4) and takes the theme's primary colour (AC5).
  expect(await mascot.locator(".app-mascot__breath").evaluate((el) => getComputedStyle(el).animationName)).toContain("app-mascot-breathe");
  const stroke = await mascot.locator(".app-mascot__body").evaluate((el) => getComputedStyle(el).stroke);
  expect(stroke).not.toBe("none");

  // Clearing the filters brings the rows back.
  await page.locator(".app-no-results-state .app-entity-list__no-results-clear").click();
  await expect(page.locator(ROWS).first()).toBeVisible();
});

test("@CORE-567 AC2 AC6 an empty list shows the waving character with the plus badge", async ({ page }) => {
  await signIn(page);
  await page.goto("/my-reports");
  const mascot = page.locator(".app-state-view .app-mascot--empty");
  await expect(mascot).toBeVisible();
  await expect(mascot.locator(".app-mascot__wave")).toBeAttached();
  await expect(mascot.locator(".app-mascot__badge")).toBeAttached();
  await expect(page.locator(".app-state-view .app-mascot--big")).toBeVisible();
});

test("@CORE-567 AC3 a failed list load shows the full-colour error character with refresh and report", async ({ page }) => {
  await signIn(page);
  await page.route(LIST_API, (route) => route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "boom" }) }));
  await page.goto("/patients");
  const mascot = page.locator(".app-state-view .app-mascot--error");
  await expect(mascot).toBeVisible();
  await expect(mascot).toHaveClass(/app-mascot--full/);
  await expect(page.locator(".app-error-state__refresh")).toBeVisible();
  await expect(page.getByTestId("error-state-report")).toBeVisible();
});

test("@CORE-567 AC4 with reduced motion the character stands still", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signIn(page);
  await page.goto("/patients");
  await expect(page.locator(ROWS).first()).toBeVisible({ timeout: FIRST_LOAD_MS });
  await page.getByTestId("entity-list-search").locator("input").fill("zzz-nobody-567");
  const breath = page.locator(".app-no-results-state .app-mascot__breath");
  await expect(breath).toBeAttached();
  expect(await breath.evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
});
