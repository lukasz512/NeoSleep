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

    test(`@NEO-263 AC2 ${l.locale}: the roadmap keeps three tiles and hides only the undated label`, async ({ page }) => {
      await page.goto(JULIO);
      await expect(page.locator(".julio-phase")).toHaveCount(3);
      await expect(page.locator(".julio-phase__chip")).toHaveCount(1);
      await expect(page.locator(".julio-phase__chip")).toContainText("2027");
      await expect(page.locator(".julio-phases")).not.toContainText(/Sin fecha|No date/);
    });

    test(`@NEO-263 AC3 ${l.locale}: training and resources and the doctor portal are live`, async ({ page }) => {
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

    const loaded = (sel: string) => async ({ page }: { page: import("@playwright/test").Page }) => {
      await page.goto(JULIO);
      await expect(page.locator(".julio-slide").first()).toBeVisible();
      const imgs = page.locator(sel);
      await expect(imgs.first()).toBeAttached();
      await imgs.last().scrollIntoViewIfNeeded();
      for (const img of await imgs.all()) {
        await img.scrollIntoViewIfNeeded();
        await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
      }
    };

    test(`@NEO-263 AC7 ${l.locale}: notifications module shows an overview image`, loaded('img.julio-slide__img[src$="/m-notifications.jpg"]'));
    test(`@NEO-263 AC8 ${l.locale}: patient app shows a blueprint`, loaded('img.julio-slide__img[src$="/bp-app.svg"]'));
    test(`@NEO-263 AC9 ${l.locale}: tenancy items are split rows with loaded graphics`, loaded(".julio-split__img"));

    test(`@NEO-263 AC18 ${l.locale}: next steps are graphic cards with loaded images`, loaded(".julio-stepper__img"));

    test(`@NEO-263 AC10 ${l.locale}: billing is a connected numbered flow`, async ({ page }) => {
      await page.goto(JULIO);
      await expect(page.locator(".julio-slide").first()).toBeVisible();
      const steps = page.locator(".julio-flow__step");
      await expect(steps.first()).toBeAttached();
      expect(await steps.count()).toBeGreaterThanOrEqual(3);
      await expect(page.locator(".julio-flow__num").first()).toHaveText("1");
    });

    test(`@NEO-263 AC11 ${l.locale}: compliance is a now / next track`, async ({ page }) => {
      await page.goto(JULIO);
      await expect(page.locator(".julio-track__now li").first()).toBeVisible();
      await expect(page.locator(".julio-track__next li").first()).toBeVisible();
    });

    test(`@NEO-263 AC12 ${l.locale}: next steps are a numbered stepper`, async ({ page }) => {
      await page.goto(JULIO);
      await expect(page.locator(".julio-slide").first()).toBeVisible();
      await expect(page.locator(".julio-stepper__step").first()).toBeAttached();
      expect(await page.locator(".julio-stepper__step").count()).toBeGreaterThanOrEqual(3);
    });
  });
}
