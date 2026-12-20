import { test, expect } from "@playwright/test";
import { E2E_EMAIL, e2ePassword } from "./credentials";

/**
 * CORE-498: one logo element lives from the boot splash through the login
 * screen and the sign-in wait, and ends on the app bar's own logo spot.
 * The real app and API run; only the entry module is held back so the splash
 * phase is observable.
 */
test.describe("persistent logo", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "layout choreography, not browser-engine-dependent");

  test("@CORE-498 AC4 the logo persists through splash, login and sign-in, then lands on the app bar", async ({ page }) => {
    await page.route("**/src/main.ts*", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      await route.continue();
    });
    await page.goto("/login", { waitUntil: "commit" });

    const logo = page.locator("#neo-flying-logo");
    await expect(logo).toBeVisible();

    await expect(page.getByLabel("Email", { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(logo).toBeVisible();

    await page.getByLabel("Email", { exact: true }).fill(E2E_EMAIL);
    await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
    await page.getByRole("button", { name: "Sign in" }).click();

    await page.waitForURL("**/calendar");
    await expect(logo).toBeVisible();

    await expect(logo).toHaveCount(0, { timeout: 15_000 });
    await expect(page.locator(".layout-app__bar-logo-link")).toBeVisible();
    await expect(page.locator(".layout-app__bar-logo-link")).toHaveCSS("visibility", "visible");
  });

  test("@CORE-510 AC3 after sign-in the logo grows to the middle, then goes home before the app appears", async ({ page }) => {
    await page.addInitScript(() => {
      type Frame = { width: number; top: number; left: number; bar: number | null; card: number };
      const w = window as unknown as { __frames3: Frame[] };
      w.__frames3 = [];
      const tick = () => {
        const el = document.getElementById("neo-flying-logo");
        if (el) {
          const r = el.getBoundingClientRect();
          const enter = document.querySelector(".app-shell__enter");
          const card = document.querySelector(".auth-card");
          w.__frames3.push({ width: r.width, top: r.top, left: r.left, bar: enter ? Number(getComputedStyle(enter).opacity) : null, card: card ? Number(getComputedStyle(card).opacity) : 0 });
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await page.goto("/login");
    await expect(page.getByLabel("Email", { exact: true })).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(4500);
    await page.getByLabel("Email", { exact: true }).fill(E2E_EMAIL);
    await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/calendar");
    await expect(page.locator("#neo-flying-logo")).toHaveCount(0, { timeout: 15_000 });

    const frames = await page.evaluate(() => (window as unknown as { __frames3: { width: number; top: number; left: number; bar: number | null; card: number }[] }).__frames3);
    const widest = Math.max(...frames.map((f) => f.width));
    expect(widest, "the logo grows past its login size on the way to the middle").toBeGreaterThan(280);
    const shown = frames.findIndex((f) => f.card > 0.95);
    expect(shown, "the card was on screen").toBeGreaterThanOrEqual(0);
    const grew = frames.slice(shown).find((f) => f.width > frames[shown].width + 4);
    expect(grew, "the logo starts to grow").toBeDefined();
    expect(grew!.card, "the card has already gone when the logo starts to move").toBeLessThan(0.05);
    const home = frames[frames.length - 1];
    const firstShown = frames.find((f) => f.bar !== null && f.bar > 0.05);
    expect(firstShown, "the app appears").toBeDefined();
    expect(Math.abs(firstShown!.top - home.top)).toBeLessThanOrEqual(1);
    expect(Math.abs(firstShown!.left - home.left)).toBeLessThanOrEqual(1);
  });

  test("@CORE-510 AC1 @CORE-510 AC2 the logo is alone before the card, and lands on the bar logo without a hop", async ({ page }) => {
    await page.addInitScript(() => {
      type Frame = { t: number; top: number; left: number };
      const w = window as unknown as { __logoFrames: Frame[] };
      w.__logoFrames = [];
      const tick = () => {
        const el = document.getElementById("neo-flying-logo");
        if (el) {
          const r = el.getBoundingClientRect();
          w.__logoFrames.push({ t: performance.now(), top: r.top, left: r.left });
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await page.goto("/login");
    await expect(page.getByLabel("Email", { exact: true })).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(4500);
    await page.getByLabel("Email", { exact: true }).fill(E2E_EMAIL);
    await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/calendar");
    await expect(page.locator("#neo-flying-logo")).toHaveCount(0, { timeout: 15_000 });

    const frames = await page.evaluate(() => (window as unknown as { __logoFrames: { t: number; top: number; left: number }[] }).__logoFrames);
    const start = frames[0];
    const firstMove = frames.find((f) => Math.abs(f.top - start.top) > 2);
    expect(firstMove, "the logo moves up when the card appears").toBeDefined();
    expect(firstMove!.t).toBeGreaterThanOrEqual(3200);

    const bar = await page.locator(".layout-app__bar-logo-link > *").evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { top: r.top, left: r.left };
    });
    const last = frames[frames.length - 1];
    expect(Math.abs(last.top - bar.top)).toBeLessThanOrEqual(1);
    expect(Math.abs(last.left - bar.left)).toBeLessThanOrEqual(1);
  });
});
