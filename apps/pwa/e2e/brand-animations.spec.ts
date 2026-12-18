import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/** CORE-545 revert: empty and success moments are plain again. Real API and Postgres. */
test.skip(({ browserName }) => browserName !== "chromium", "CSS animations, not browser-engine-dependent");

const RESULTLESS = ".app-entity-list__no-results-icon-wrap";

async function signIn(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

const animationOf = (page: Page, selector: string, pseudo?: string) =>
  page.locator(selector).first().evaluate((el, p) => getComputedStyle(el, p ?? undefined).animationName, pseudo ?? null);

test("@CORE-545 AC1 an empty search and an empty list stay still", async ({ page }) => {
  await signIn(page);

  await page.goto("/patients?q=zzz-nobody-545");
  await page.getByRole("searchbox", { name: /search/i }).first().fill("zzz-nobody-545");
  await expect(page.locator(RESULTLESS)).toBeVisible();
  expect(await animationOf(page, RESULTLESS, "::after")).toBe("none");

  await page.goto("/my-reports");
  expect(await animationOf(page, ".app-state-view__icon", "::after")).toBe("none");
});

test("@CORE-545 AC1 a saved note shows a still check", async ({ page }) => {
  await signIn(page);
  await page.goto(`/patients/${process.env.E2E_PATIENT_ID}`);
  await page.getByRole("tab", { name: /notes/i }).click();
  await page.locator(".note-composer textarea").first().fill("CORE-545 revert check");
  await page.locator(".note-composer__submit").first().click();
  await expect(page.locator(".notif-toast--success")).toBeVisible();
  expect(await animationOf(page, ".notif-toast--success .notif-toast__icon")).toBe("none");
  expect(await animationOf(page, ".notif-toast--success .notif-toast__tile", "::after")).toBe("none");
  await expect(page.getByText("CORE-545 revert check").first()).toBeVisible();
});
