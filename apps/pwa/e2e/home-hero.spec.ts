import { test, expect } from "@playwright/test";

/**
 * CORE-616: the public home hero (apps/web). Real browser, no API stubs, no harness page.
 * Chromium only: the scroll-driven layout is CSS, not engine-dependent.
 */
test.skip(({ browserName }) => browserName !== "chromium", "layout logic only, not browser-engine-dependent");

const HOME = process.env.WEB_URL ?? "http://localhost:5174/";

async function scrollHeroTo(page: import("@playwright/test").Page, fraction: number): Promise<void> {
  await page.locator(".home-hero").waitFor();
  await page.evaluate((f) => {
    const el = document.querySelector(".home-hero") as HTMLElement;
    const stage = el.firstElementChild as HTMLElement;
    const span = el.offsetHeight - stage.offsetHeight;
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY + span * f);
  }, fraction);
  await page.waitForTimeout(300);
}

test("@CORE-616 AC1 the hero shows copy, both CTAs and the sleeping photo in an arch", async ({ page }) => {
  await page.goto(HOME);
  await expect(page.locator(".home-hero__title")).toBeVisible();
  await expect(page.locator(".home-hero__ctas--intro .home-btn")).toHaveCount(2);
  await expect(page.locator(".home-hero__photo--night")).toBeVisible();
  const clip = await page.locator(".home-hero__arch").evaluate((el) => getComputedStyle(el).clipPath);
  expect(clip).toContain("inset");
});

test("@CORE-616 AC2 scrolling opens the arch to full bleed and sweeps the morning photo in", async ({ page }) => {
  await page.goto(HOME);
  await scrollHeroTo(page, 1);
  const p = await page.locator(".home-hero").evaluate((el) => Number(getComputedStyle(el).getPropertyValue("--p")));
  expect(p).toBeGreaterThan(0.95);
  // The stage must stay pinned under the header while the arch opens (no clipping ancestor).
  await scrollHeroTo(page, 0.5);
  const top = await page.locator(".home-hero__stage").evaluate((el) => Math.round(el.getBoundingClientRect().top));
  const header = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--website-header-height")) || 72);
  expect(top).toBe(Math.round(header));
  const mask = await page.locator(".home-hero__photo--day").evaluate((el) => getComputedStyle(el).maskImage || getComputedStyle(el).webkitMaskImage);
  expect(mask).toContain("linear-gradient");
});

test("@CORE-616 AC3 at the end a glass card offers the primary CTA over the morning photo", async ({ page }) => {
  await page.goto(HOME);
  await scrollHeroTo(page, 1);
  await expect(page.locator(".home-hero__glass .home-btn--primary")).toBeVisible();
  const opacity = await page.locator(".home-hero__glass").evaluate((el) => Number(getComputedStyle(el).opacity));
  expect(opacity).toBeGreaterThan(0.95);
});

test("@CORE-616 AC4 under reduced motion the hero is static with all content", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(HOME);
  await expect(page.locator(".home-hero.home-hero--static")).toBeVisible();
  await expect(page.locator(".home-hero__title")).toBeVisible();
  await expect(page.locator(".home-hero__ctas--intro .home-btn--primary")).toBeVisible();
  await expect(page.locator(".home-hero__glass")).toBeHidden();
});
