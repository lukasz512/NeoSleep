import { test, expect } from "@playwright/test";
import { E2E_EMAIL, e2ePassword } from "./credentials";

/** CORE-663: phone header and bottom nav as liquid glass. Real API and Postgres. Chromium only. */
test.skip(({ browserName }) => browserName !== "chromium", "layout logic only, not browser-engine-dependent");
test.use({ viewport: { width: 390, height: 844 } });

async function signInToPatients(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto("/patients");
  await expect(page.locator(".layout-page-header")).toBeVisible();
}

const headerBlur = (page: import("@playwright/test").Page) =>
  page.locator(".layout-main__inner > .layout-page-header").evaluate((el) => {
    const cs = getComputedStyle(el, "::before");
    const m = /blur\(([\d.]+)px\)/.exec(cs.backdropFilter);
    return { blur: m ? Number(m[1]) : 0, bg: cs.backgroundColor, shadow: getComputedStyle(el).boxShadow };
  });

test("@CORE-663 AC1 the page header spans exactly the sheet's width", async ({ page }) => {
  await signInToPatients(page);
  const sheet = await page.locator(".layout-main__inner").first().boundingBox();
  const head = await page.locator(".layout-main__inner > .layout-page-header").boundingBox();
  expect(sheet && head).toBeTruthy();
  expect(Math.abs(head!.x - sheet!.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(head!.width - sheet!.width)).toBeLessThanOrEqual(1);
});

test("@CORE-663 AC2 the header is frosted at rest with no band or line", async ({ page }) => {
  await signInToPatients(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  const rest = await headerBlur(page);
  expect(rest.blur).toBeGreaterThan(0);
  expect(rest.shadow).toBe("none");
  const bg = await page
    .locator(".layout-main__inner > .layout-page-header")
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(bg).toBe("rgba(0, 0, 0, 0)");
});

test("@CORE-663 AC3 scrolling deepens the header's blur", async ({ page }) => {
  await signInToPatients(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  const rest = await headerBlur(page);
  await page.evaluate(() => {
    document.body.style.minHeight = "3000px";
    window.scrollTo(0, 600);
  });
  await expect.poll(async () => (await headerBlur(page)).blur).toBeGreaterThan(rest.blur);
});

test("@CORE-663 AC4 the bottom blur starts above the nav and lets taps through", async ({ page }) => {
  await signInToPatients(page);
  const fade = page.locator(".app-shell__bottom-fade");
  const f = await fade.boundingBox();
  // The collapsed pill is 64 px plus 2 x 10 px float; the blur reaches at least 60 px above that.
  expect(f!.height).toBeGreaterThanOrEqual(64 + 20 + 60);
  expect(await fade.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none");
});
