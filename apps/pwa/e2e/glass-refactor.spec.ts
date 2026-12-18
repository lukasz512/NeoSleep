import { test, expect, type Page } from "@playwright/test";
import { E2E_EMAIL, e2ePassword } from "./credentials";

/** CORE-456: the sheet shadow, the washes and the table rules on the real app. Real API and Postgres. Chromium only. */
test.skip(({ browserName }) => browserName !== "chromium", "CSS tokens, not browser-engine-dependent");
test.use({ viewport: { width: 1280, height: 800 } });

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

test("@CORE-456 AC1 @CORE-456 AC2 @CORE-456 AC3 the signed-in sheet wears the soft shadow, light washes and corner-light rim, also after a reload", async ({ page }) => {
  await signIn(page);
  for (const pass of ["first load", "after reload"]) {
    const sheet = page.locator(".layout-main__inner");
    await expect(sheet, pass).toBeVisible();
    const style = await sheet.evaluate((el) => {
      const root = getComputedStyle(document.documentElement);
      return { shadow: getComputedStyle(el).boxShadow, washes: root.getPropertyValue("--glass-backdrop"), corner: root.getPropertyValue("--glass-corner-light") };
    });
    expect(style.shadow, pass).toContain("inset");
    expect(style.shadow, pass).toMatch(/0px 6px 12px -6px/);
    for (const m of style.washes.matchAll(/\/\s*([\d.]+)\)/g)) expect(Number(m[1]), pass).toBeLessThanOrEqual(0.1);
    expect(style.corner, pass).toMatch(/inset 1\.5px 1\.5px/);
    await page.reload();
  }
});

test("@CORE-456 AC4 the patients table header is glass and its th/td rules draw in on load", async ({ page }) => {
  await signIn(page);
  // Same path as patient-data-flow: click the nav link (no second cold load), then wait for the list to settle.
  await page.getByRole("link", { name: /patients/i }).first().click();
  await page.waitForURL("**/patients");
  const th = page.locator(".app-entity-list__table thead th").first();
  await expect(th).toBeVisible({ timeout: 20_000 });
  const header = await th.evaluate((el) => ({ anim: getComputedStyle(el).animationName, blur: getComputedStyle(el).backdropFilter }));
  // Vue's scoped CSS suffixes keyframe names with a hash, so match the prefix.
  expect(header.anim).toMatch(/^app-entity-list-rule-draw/);
  expect(header.blur).toContain("blur");
  const td = page.locator(".app-entity-list__table tbody td").first();
  if (await td.count()) expect(await td.evaluate((el) => getComputedStyle(el).animationName)).toMatch(/^app-entity-list-rule-draw/);
});
