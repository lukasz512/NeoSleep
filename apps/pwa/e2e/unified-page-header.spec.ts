import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, E2E_EMAIL, e2ePassword } from "./credentials";

/** CORE-413: one sticky page header for every main-menu module. Real API and Postgres. Chromium only. */
test.skip(({ browserName }) => browserName !== "chromium", "layout logic only, not browser-engine-dependent");

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

/** The e2e database may hold only a few rows, so make the page tall enough to scroll. */
async function makeTall(page: Page) {
  await page.addStyleTag({ content: ".layout-main__inner{min-height:3000px !important}" });
}

const scrollTo = (page: Page, y: number) => page.evaluate((top) => window.scrollTo(0, top), y);

const titleSize = (page: Page) =>
  page.locator(".layout-page-header .layout-appbar__title").first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));

const iconSize = (page: Page) =>
  page.locator(".layout-page-header .layout-appbar__icon").first().evaluate((el) => el.getBoundingClientRect().width);

test.describe("desktop", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("@CORE-413 AC1 the header stays stuck below the app bar while a long list scrolls, also on the next module", async ({ page }) => {
    await login(page, E2E_EMAIL);
    for (const path of ["/patients", "/calendar"]) {
      await page.goto(path);
      const header = page.locator(".layout-page-header").first();
      await expect(header).toBeVisible();
      await makeTall(page);
      await scrollTo(page, 600);
      // The app bar slides in on entry (app-shell__enter), so read its bottom in the same retry as the header top, not once up front.
      await expect(async () => {
        const top = await header.evaluate((el) => el.getBoundingClientRect().top);
        const barBottom = await page.evaluate(() => document.querySelector(".v-app-bar")?.getBoundingClientRect().bottom ?? 0);
        expect(Math.abs(top - barBottom), `header top ${top} vs app bar bottom ${barBottom} on ${path}`).toBeLessThanOrEqual(1);
      }).toPass({ timeout: 10000 });
    }
  });

  test("@CORE-413 AC2 the subtitle folds away on scroll and returns at the top", async ({ page }) => {
    await login(page, E2E_EMAIL);
    await page.goto("/patients");
    const subtitle = page.getByTestId("page-header-subtitle");
    await expect(subtitle).toBeVisible();
    await makeTall(page);
    await scrollTo(page, 600);
    await expect(async () => {
      expect(Number(await subtitle.evaluate((el) => getComputedStyle(el).opacity))).toBe(0);
    }).toPass({ timeout: 5000 });
    await scrollTo(page, 0);
    await expect(async () => {
      expect(Number(await subtitle.evaluate((el) => getComputedStyle(el).opacity))).toBe(1);
    }).toPass({ timeout: 5000 });
  });

  test("@CORE-413 AC3 the title and icon shrink on scroll (28 to 20 px) and grow back at the top", async ({ page }) => {
    await login(page, E2E_EMAIL);
    await page.goto("/patients");
    await expect(page.locator(".layout-page-header")).toBeVisible();
    await makeTall(page);
    await expect(async () => expect(await titleSize(page)).toBe(28)).toPass({ timeout: 5000 });
    await scrollTo(page, 600);
    await expect(async () => expect(await titleSize(page)).toBe(20)).toPass({ timeout: 5000 });
    expect(await iconSize(page)).toBeLessThan(28);
    await scrollTo(page, 0);
    await expect(async () => expect(await titleSize(page)).toBe(28)).toPass({ timeout: 5000 });
  });
});

test.describe("admin modules", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("@CORE-413 AC4 Patients, Board and Documents get their title from the shared header and draw none of their own", async ({ page }) => {
    await login(page, E2E_ADMIN_EMAIL);
    for (const path of ["/patients", "/platform/board", "/documents"]) {
      await page.goto(path);
      await expect(page.locator(".layout-main__inner"), `layout rendered on ${path}`).toBeVisible({ timeout: 15000 });
      await expect(page.locator(".layout-page-header .layout-appbar__title").first(), `shared title on ${path}`).toBeVisible({ timeout: 15000 });
      await expect(page.locator("main h1, .layout-main h1"), `no own h1 on ${path}`).toHaveCount(0);
    }
  });
});

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("@CORE-413 AC5 on a phone the scrolled header keeps icon, small title and actions; Calendar keeps its own header", async ({ page }) => {
    await login(page, E2E_EMAIL);
    await page.goto("/patients");
    await expect(page.locator(".layout-page-header")).toBeVisible();
    await makeTall(page);
    await expect(async () => expect(await titleSize(page)).toBe(24)).toPass({ timeout: 5000 });
    await scrollTo(page, 600);
    await expect(async () => expect(await titleSize(page)).toBe(17)).toPass({ timeout: 5000 });
    await expect(page.locator(".layout-page-header .layout-appbar__icon").first()).toBeVisible();
    await expect(page.locator(".layout-page-header__actions")).toBeVisible();
    await expect(page.getByTestId("page-header-subtitle")).toHaveCount(0);

    await page.goto("/calendar");
    await expect(page.locator(".layout-page-header")).toBeHidden();
  });
});
