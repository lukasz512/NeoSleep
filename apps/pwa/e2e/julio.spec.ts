import { test, expect } from "@playwright/test";

/**
 * Private /julio proposal page (NEO-263), served by apps/web. Real browser, no API stubs and no
 * harness page: the web dev server is started by playwright.config.ts. The page follows the
 * browser language (es-MX -> Spanish, anything else -> English).
 */

const JULIO = "http://localhost:5174/julio";

const LANGS = [
  { locale: "es-MX", live: "Operativo", workBoard: /Tablero de trabajo/i },
  { locale: "en-US", live: "Live", workBoard: /Work board/i },
] as const;

for (const l of LANGS) {
  test.describe(l.locale, () => {
    test.use({ locale: l.locale, viewport: { width: 1280, height: 800 } });

    test(`@NEO-263 AC1 ${l.locale}: the work board module is not on the page`, async ({ page }) => {
      await page.goto(JULIO);
      await expect(page.locator(".julio-slide").first()).toBeVisible();
      await expect(page.locator(".julio-slide__title").filter({ hasText: l.workBoard })).toHaveCount(0);
    });

    test(`@NEO-263 AC2 ${l.locale}: the roadmap shows only the dated tile`, async ({ page }) => {
      await page.goto(JULIO);
      await expect(page.locator(".julio-phase")).toHaveCount(1);
      await expect(page.locator(".julio-phase__chip")).toContainText("2027");
    });

    test(`@NEO-263 AC3 ${l.locale}: resources/stock and the doctor portal are live`, async ({ page }) => {
      await page.goto(JULIO);
      await expect(page.locator(".julio-slide").first()).toBeVisible();
      const slides = page.locator(".julio-slide");
      const live = slides.filter({ has: page.locator(".julio-pill--live") });
      expect(await live.count()).toBeGreaterThanOrEqual(2);
      await expect(page.locator(".julio-pill--live").first()).toContainText(l.live);
    });

    test(`@NEO-263 AC4 ${l.locale}: appointments shows the real calendar screenshot`, async ({ page }) => {
      await page.goto(JULIO);
      const img = page.locator('img.julio-slide__img[src$="/m-calendar.jpg"]');
      await img.scrollIntoViewIfNeeded();
      await expect(img).toBeVisible();
      expect(await img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    });

    test(`@NEO-263 AC5 ${l.locale}: module slides are wide with the image beside the text`, async ({ page }) => {
      await page.goto(JULIO);
      const slide = page.locator(".julio-slide--wide").first();
      const box = (await slide.boundingBox())!;
      expect(box.width).toBeGreaterThan(1280 * 0.7);
      const art = (await slide.locator(".julio-slide__art").boundingBox())!;
      const body = (await slide.locator(".julio-slide__body").boundingBox())!;
      expect(Math.abs(art.y - body.y)).toBeLessThan(box.height / 2);
      expect(art.x).not.toBe(body.x);
    });

    test(`@NEO-263 AC6 ${l.locale}: every security control has a loaded image in a grid`, async ({ page }) => {
      await page.goto(JULIO);
      await expect(page.locator(".julio-slide").first()).toBeVisible();
      const cards = page.locator(".julio-security__card");
      expect(await cards.count()).toBeGreaterThanOrEqual(6);
      const imgs = page.locator(".julio-security__img");
      await imgs.last().scrollIntoViewIfNeeded();
      await expect(imgs).toHaveCount(await cards.count());
      for (const img of await imgs.all()) {
        await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
      }
    });
  });
}
