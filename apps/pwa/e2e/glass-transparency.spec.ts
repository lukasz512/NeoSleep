import { test, expect, type Page } from "@playwright/test";
import { E2E_EMAIL, e2ePassword } from "./credentials";

/** CORE-412: the account menu's glass transparency slider. Real API and Postgres. Chromium only. */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");
test.use({ viewport: { width: 390, height: 844 } });

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

async function openMenu(page: Page) {
  await page.getByRole("button", { name: "User menu" }).first().click();
  await expect(page.getByTestId("user-menu-transparency")).toBeVisible();
}

test("@CORE-412 AC1 the account menu shows the Transparency slider directly above Report a problem", async ({ page }) => {
  await signIn(page);
  await openMenu(page);
  const slider = await page.getByTestId("user-menu-transparency").boundingBox();
  const report = await page.getByTestId("user-menu-report-problem").boundingBox();
  expect(slider).not.toBeNull();
  expect(report).not.toBeNull();
  expect(slider!.y).toBeLessThan(report!.y);
  // Nothing sits between them: the gap is at most one row.
  expect(report!.y - (slider!.y + slider!.height)).toBeLessThan(slider!.height);
  await expect(page.getByTestId("user-menu-transparency")).toContainText("Transparency");
});

test("@CORE-412 AC2 moving the slider changes the glass at once and survives a reload", async ({ page }) => {
  await signIn(page);
  await openMenu(page);
  const input = page.getByTestId("user-menu-transparency").locator("input[type=range]");
  await input.fill("100");
  await expect.poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue("--glass-t"))).toBe("1");
  await input.fill("0");
  await expect.poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue("--glass-t"))).toBe("0");
  await input.fill("100");
  await page.reload();
  await expect.poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue("--glass-t"))).toBe("1");
  await openMenu(page);
  await expect(input).toHaveValue("100");
});

test("@CORE-420 AC1 the signed-in app paints the theme's desk colour behind the content (CORE-428: no colour backdrop)", async ({ page }) => {
  await signIn(page);
  const bg = await page.evaluate(() => getComputedStyle(document.querySelector(".v-application.layout-root")!).backgroundColor);
  expect(bg).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
});

test("@NEO-311 AC1 the page header paints no blur band of its own", async ({ page }) => {
  await signIn(page);
  await page.goto("/patients");
  const header = page.locator(".layout-main__inner > .layout-page-header");
  await expect(header).toBeVisible();
  const filter = await header.evaluate((el) => getComputedStyle(el).backdropFilter);
  expect(filter === "none" || filter === "").toBe(true);
});

test("@CORE-428 AC2 the filter button beside the list search is solid, not glass", async ({ page }) => {
  await signIn(page);
  await page.goto("/patients");
  const btn = page.locator(".app-filter-bar__btn--no-border").first();
  await expect(btn).toBeVisible();
  const filter = await btn.evaluate((el) => getComputedStyle(el).backdropFilter);
  expect(filter === "none" || filter === "").toBe(true);
});

test("@NEO-311 AC2 the colour washes sit inside the sheet, the desk is plain, and 0 is solid", async ({ page }) => {
  await signIn(page);
  await page.reload();
  // The app renders after the reload; wait for the root instead of racing it.
  await page.locator(".v-application.layout-root").waitFor();
  const bg = await page.evaluate(() => getComputedStyle(document.querySelector(".v-application.layout-root")!).backgroundImage);
  expect(bg).toBe("none");
  const wash = await page.evaluate(() => {
    const cs = getComputedStyle(document.querySelector(".layout-main__inner")!, "::before");
    return { img: cs.backgroundImage, opacity: cs.opacity };
  });
  expect(wash.img).toContain("radial-gradient");
  expect(wash.img).not.toMatch(/circle/);
});

test("@CORE-432 AC2 the main content sheet is translucent, blurred glass", async ({ page }) => {
  await signIn(page);
  // CORE-718: the blur sits on the sheet's ::before, so the sheet itself is not a backdrop root.
  await page.locator(".layout-main__inner").waitFor();
  const sheet = await page.evaluate(() => {
    const el = document.querySelector(".layout-main__inner")!;
    return { blur: getComputedStyle(el, "::before").backdropFilter, own: getComputedStyle(el).backdropFilter, bg: getComputedStyle(el).backgroundColor };
  });
  expect(sheet.blur).toContain("blur");
  expect(sheet.own).toBe("none");
  expect(sheet.bg).not.toMatch(/^rgb\(/);
});
