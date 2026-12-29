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

/** Alpha of the header glass's top colour stop (the layer is a gradient, so read it from the image). */
const headerTint = (page: import("@playwright/test").Page) =>
  page.locator(".layout-main__inner > .layout-page-header").evaluate((el) => {
    const img = getComputedStyle(el, "::before").backgroundImage;
    const m = /rgba?\(([^)]*)\)/.exec(img);
    const parts = (m?.[1] ?? "").split(/[ ,/]+/).filter(Boolean);
    return parts.length > 3 ? Number(parts[3]) : 1;
  });

test("@CORE-663 AC1 the page header spans exactly the sheet's width", async ({ page }) => {
  await signInToPatients(page);
  const sheet = await page.locator(".layout-main__inner").first().boundingBox();
  const head = await page.locator(".layout-main__inner > .layout-page-header").boundingBox();
  expect(sheet && head).toBeTruthy();
  expect(Math.abs(head!.x - sheet!.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(head!.width - sheet!.width)).toBeLessThanOrEqual(1);
});

test("@CORE-663 AC2 the header is tinted at rest with no band or line", async ({ page }) => {
  await signInToPatients(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  const tint = await headerTint(page);
  expect(tint).toBeGreaterThan(0.3);
  expect(tint).toBeLessThan(0.7);
  const own = await page
    .locator(".layout-main__inner > .layout-page-header")
    .evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor, shadow: getComputedStyle(el).boxShadow }));
  expect(own.bg).toBe("rgba(0, 0, 0, 0)");
  expect(own.shadow).toBe("none");
});

test("@CORE-663 AC3 scrolled, the title and filters sit in an inset glass card, a little wider than the content", async ({ page }) => {
  await signInToPatients(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  const card = (el: Element) => {
    const cs = getComputedStyle(el, "::after");
    return { opacity: Number(cs.opacity), radius: parseFloat(cs.borderTopLeftRadius), left: parseFloat(cs.left), width: parseFloat(cs.width) };
  };
  const header = page.locator(".layout-main__inner > .layout-page-header");
  expect((await header.evaluate(card)).opacity).toBe(0);
  await page.evaluate(() => {
    document.body.style.minHeight = "3000px";
    window.scrollTo(0, 900);
  });
  await expect.poll(async () => (await header.evaluate(card)).opacity).toBeGreaterThan(0.95);
  const c = await header.evaluate(card);
  const head = await header.boundingBox();
  expect(c.radius).toBeGreaterThanOrEqual(16);
  // Inset from the sheet's sides, yet wider than the 16 px content padding.
  expect(c.left).toBeGreaterThan(0);
  expect(c.left).toBeLessThan(16);
  expect(c.width).toBeLessThan(head!.width);
});

test("@CORE-663 AC4 the bottom blur starts above the nav and lets taps through", async ({ page }) => {
  await signInToPatients(page);
  const fade = page.locator(".app-shell__bottom-fade");
  const f = await fade.boundingBox();
  // The collapsed pill is 64 px plus 2 x 10 px float; the blur reaches at least 60 px above that.
  expect(f!.height).toBeGreaterThanOrEqual(64 + 20 + 60);
  expect(await fade.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none");
});

test("@CORE-718 AC1 AC2 the sheet is not a backdrop root and the scrolled header card blurs what is under it", async ({ page }) => {
  await signInToPatients(page);
  const filters = await page.locator(".layout-main__inner > .layout-page-header").evaluate((el) => {
    const sheet = el.parentElement as HTMLElement;
    return {
      sheet: getComputedStyle(sheet).backdropFilter,
      desk: getComputedStyle(sheet, "::before").backdropFilter,
      card: getComputedStyle(el, "::after").backdropFilter,
    };
  });
  expect(filters.sheet).toBe("none");
  expect(filters.desk).toContain("blur");
  expect(filters.card).toContain("blur");
});
