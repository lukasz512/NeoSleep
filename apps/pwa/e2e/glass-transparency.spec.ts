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

test("@CORE-420 AC1 the signed-in app paints a colour backdrop behind the glass", async ({ page }) => {
  await signIn(page);
  const bg = await page.evaluate(() => getComputedStyle(document.querySelector(".v-application.layout-root")!).backgroundImage);
  expect(bg).toContain("radial-gradient");
});

test("@CORE-428 AC1 the backdrop is one soft glow, not several hard-edged orbs", async ({ page }) => {
  await signIn(page);
  const bg = await page.evaluate(() => getComputedStyle(document.querySelector(".v-application.layout-root")!).backgroundImage);
  expect(bg.match(/radial-gradient\(/g)).toHaveLength(1);
});

test("@CORE-428 AC4 the biggest card (content sheet) is blurred thin glass, not an opaque panel", async ({ page }) => {
  await signIn(page);
  await page.goto("/patients");
  const sheet = page.locator(".layout-main__inner");
  await expect(sheet).toBeVisible();
  const css = await sheet.evaluate((el) => {
    const s = getComputedStyle(el);
    return { filter: s.backdropFilter || s.webkitBackdropFilter, bg: s.backgroundColor };
  });
  expect(css.filter).toContain("blur");
  const alpha = Number(css.bg.match(/\/\s*([\d.]+)\)/)?.[1] ?? "1");
  expect(alpha).toBeLessThan(0.5);
});

test("@CORE-428 AC2 the filter button beside the list search is solid, not glass", async ({ page }) => {
  await signIn(page);
  await page.goto("/patients");
  const btn = page.locator(".app-filter-bar__btn--no-border").first();
  await expect(btn).toBeVisible();
  const filter = await btn.evaluate((el) => getComputedStyle(el).backdropFilter);
  expect(filter === "none" || filter === "").toBe(true);
});
