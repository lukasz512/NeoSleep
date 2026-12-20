import { test, expect, type Page } from "@playwright/test";

/**
 * CORE-4: the bell opens the shared glass card (AppGlassPopover). jsdom has
 * no layout, so a real browser checks where it lands: the bell tile sits in
 * the card's top-right corner (16 px inset, like the account menu's avatar)
 * and the phone card fits the screen. Harness: e2e/harness/notification-center.ts.
 */

async function box(page: Page, selector: string) {
  const b = await page.locator(selector).first().boundingBox();
  if (!b) throw new Error(`no box for ${selector}`);
  return b;
}

async function openAndSettle(page: Page, extra = false) {
  // The harness dates its rows "a few minutes ago": pin the clock to noon, or just after midnight they read "Yesterday".
  await page.clock.install({ time: new Date().setHours(12, 0, 0, 0) });
  await page.goto(`/e2e/harness/notification-center.html?open=1${extra ? "&extra=1" : ""}`);
  await expect(page.getByRole("dialog", { name: "Notifications" })).toBeVisible();
  // Wait for the flight to land: open class on, no running transition, box still.
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const el = document.querySelector('[data-testid="notification-center"] [data-motion="avatar"]');
        if (!el?.closest(".glass-popover--open")) return false;
        if (el.getAnimations().some((a) => a.playState === "running")) return false;
        const read = () => JSON.stringify(el.getBoundingClientRect());
        const before = read();
        await new Promise((r) => setTimeout(r, 100));
        return before === read();
      }),
    )
    .toBe(true);
}

test("desktop: the bell lands in the card's top-right corner", async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await openAndSettle(page);
  const card = await box(page, '[data-testid="notification-center"]');
  const anchor = await box(page, '[data-testid="notification-center"] [data-motion="avatar"]');
  expect(Math.abs(anchor.width - 40)).toBeLessThan(1);
  expect(Math.abs(card.x + card.width - (anchor.x + anchor.width) - 16)).toBeLessThan(1.5);
  expect(Math.abs(anchor.y - card.y - 16)).toBeLessThan(1.5);
  await expect(page.locator(".notif-center__group-title", { hasText: "Today" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Notifications" })).toHaveCount(0);
});

test("@NEO-322 AC2 every row's time sits fully inside the card, on the phone too", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openAndSettle(page);
  const list = await box(page, ".notif-center__list");
  const times = page.locator(".notif-row__time");
  const count = await times.count();
  expect(count).toBeGreaterThan(3);
  for (let i = 0; i < count; i++) {
    const t = await times.nth(i).boundingBox();
    expect(t!.x).toBeGreaterThanOrEqual(list.x);
    expect(t!.x + t!.width).toBeLessThanOrEqual(list.x + list.width + 0.5);
    expect(await times.nth(i).evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  }
});

test("@NEO-322 AC1 @NEO-322 AC3 day headings stand over the glass, translucent", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openAndSettle(page);
  const headings = page.locator(".notif-center__group-title");
  expect(await headings.count()).toBeGreaterThan(1);
  await expect(headings.first()).toHaveText("Today");
  const alpha = await headings.first().evaluate((el) => {
    const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g) ?? [];
    return m.length > 3 ? Number(m[3]) : 1;
  });
  expect(alpha).toBeLessThan(0.5);
});

test("@NEO-322 AC5 mark all in Unread clears rows and headings, then the empty state", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openAndSettle(page);
  await page.getByRole("tab", { name: /unread/i }).click();
  await page.locator(".notif-center__mark-all").click();
  await expect(page.getByTestId("notif-empty")).toBeVisible({ timeout: 8000 });
  await expect(page.locator(".notif-center__group-title")).toHaveCount(0);
  await expect(page.locator(".notif-row")).toHaveCount(0);
});

test("@CORE-437 AC3 a row's buttons sit inside its surface, below the text, nothing overlaps", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openAndSettle(page, true);
  const swipe = await box(page, '[data-testid="notif-row-n7"] .notif-row__swipe');
  const text = await box(page, '[data-testid="notif-row-n7"] .notif-row__text');
  const actions = await box(page, '[data-testid="notif-row-n7"] .notif-row__actions');
  expect(actions.y).toBeGreaterThanOrEqual(text.y + text.height);
  expect(actions.y + actions.height).toBeLessThanOrEqual(swipe.y + swipe.height + 0.5);
  // the Call button is a real touch target
  expect((await box(page, '[data-testid="notif-row-n7"] .notif-row__action')).height).toBeGreaterThanOrEqual(32);
});

test("@CORE-437 AC2 a settled row shows why and no buttons", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openAndSettle(page, true);
  await expect(page.getByTestId("notif-resolved-n8")).toHaveText("Patient confirmed");
  await expect(page.locator('[data-testid="notif-row-n8"] .notif-row__action')).toHaveCount(0);
});

test("@CORE-437 AC5 the card unfolds with a height transition when the rows arrive late", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/e2e/harness/notification-center.html?delay=1500");
  await page.locator(".notif-center__bell").click();
  await expect(page.getByText("Loading")).toBeVisible();
  const small = (await box(page, ".notif-center__list")).height;
  // Record the height transition as an event: a one-off getAnimations() check raced the
  // ResizeObserver (not started yet) and slow CI runners (already finished).
  await page.evaluate(() => {
    const w = window as unknown as { __heightRuns: number };
    w.__heightRuns = 0;
    document.querySelector(".notif-center__list")!.addEventListener("transitionrun", (e) => {
      if ((e as TransitionEvent).propertyName === "height") w.__heightRuns += 1;
    });
  });
  await expect(page.locator('[data-testid^="notif-row-"]').first()).toBeAttached();
  // the list eases up when the rows land, and ends taller than the "Loading" box
  await expect.poll(() => page.evaluate(() => (window as unknown as { __heightRuns: number }).__heightRuns)).toBeGreaterThan(0);
  await expect.poll(async () => (await box(page, ".notif-center__list")).height).toBeGreaterThan(small + 100);
});

test("phone: the card spans the screen with an 8 px margin", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openAndSettle(page);
  const card = await box(page, '[data-testid="notification-center"]');
  expect(Math.abs(card.x - 8)).toBeLessThan(1);
  expect(Math.abs(card.width - (390 - 16))).toBeLessThan(1);
  expect(card.y + card.height).toBeLessThanOrEqual(844);
});

test("phone: pulling the card up from a row closes it, like the account card", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openAndSettle(page);
  // the fixture list fits on the screen, so the whole card takes the swipe
  await expect(page.locator(".notif-center__list.glass-popover__scroll--fits")).toHaveCount(1);
  const row = await box(page, '[data-testid="notif-row-n3"]');
  await page.mouse.move(row.x + row.width / 2, row.y + row.height / 2);
  await page.mouse.down();
  await page.mouse.move(row.x + row.width / 2, row.y - 60, { steps: 4 });
  await page.mouse.move(row.x + row.width / 2, row.y - 160, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByRole("dialog", { name: "Notifications" })).toHaveCount(0);
});
