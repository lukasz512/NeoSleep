import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, E2E_EMAIL, e2ePassword } from "./credentials";
import { pdfWithPages } from "./pdf";

/** CORE-541: one motion for menus and toasts. Real API and Postgres. Chromium only. */
test.skip(
  ({ browserName }) => browserName !== "chromium",
  "app logic only, not browser-engine-dependent",
);

async function openResources(page: Page, email = E2E_EMAIL) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto("/resources");
  await expect(page.getByTestId("resource-document-tile").first()).toBeVisible({ timeout: 30_000 });
}

type Sample = { x: number; y: number; label: number; leaving: boolean; blur: string };

/**
 * Samples the menu's enter and leave transitions at fixed points of their own timeline.
 * Pausing and seeking them makes the result independent of how many frames the machine draws.
 */
async function watchMenu(page: Page) {
  await page.evaluate(() => {
    const samples: Sample[] = [];
    (window as unknown as { __samples: Sample[] }).__samples = samples;
    const done = new Set<string>();
    new MutationObserver((records) => {
      for (const { target } of records) {
        const panel = target as HTMLElement;
        if (!panel.matches(".app-menu.v-overlay__content")) continue;
        const phase = ["neo-menu-enter-to", "neo-menu-leave-to"].find((name) => panel.classList.contains(name));
        if (!phase || done.has(phase)) continue;
        done.add(phase);
        const animations = panel.getAnimations();
        for (const animation of animations) animation.pause();
        for (const progress of [0, 0.25, 0.5, 0.75]) {
          for (const animation of animations) {
            animation.currentTime = progress * Number(animation.effect!.getComputedTiming().endTime);
          }
          const style = getComputedStyle(panel);
          const matrix = new DOMMatrix(style.transform === "none" ? undefined : style.transform);
          let opacity = 1;
          const label = panel.querySelector<HTMLElement>(".v-list-item__content")!;
          for (let el: HTMLElement | null = label; el && el !== panel; el = el.parentElement) {
            opacity *= Number(getComputedStyle(el).opacity);
          }
          const leaving = phase === "neo-menu-leave-to";
          samples.push({ x: matrix.a, y: matrix.d, label: opacity, leaving, blur: style.backdropFilter });
        }
        for (const animation of animations) animation.play();
      }
    }).observe(document.body, { attributes: true, attributeFilter: ["class"], subtree: true });
  });
}

const samplesOf = (page: Page) => page.evaluate(() => (window as unknown as { __samples: Sample[] }).__samples);

const openMenu = (page: Page) =>
  page.getByTestId("resource-document-tile").first().getByTestId("document-menu").click();

test("@CORE-541 AC1 @CORE-541 AC2 a context menu grows evenly with its labels, and leaves the same way", async ({ page }) => {
  await openResources(page);
  await watchMenu(page);
  await openMenu(page);
  await expect(page.locator(".app-menu.v-overlay__content")).toBeVisible();
  await expect.poll(async () => (await samplesOf(page)).length).toBe(4);
  await page.keyboard.press("Escape");
  await expect(page.locator(".app-menu.v-overlay__content")).toBeHidden();

  await expect.poll(async () => (await samplesOf(page)).length).toBe(8);
  const seen = await samplesOf(page);
  const entering = seen.filter((f) => !f.leaving);
  expect(Math.min(...entering.map((f) => f.x))).toBeLessThan(0.9);
  for (const f of seen) {
    expect(Math.abs(f.x - f.y)).toBeLessThan(0.01);
    expect(f.label).toBe(1);
    expect(f.blur).not.toBe("none");
  }
  expect(seen.some((f) => f.leaving && f.x < 1)).toBe(true);
});

test("@CORE-541 AC4 with reduce motion a context menu only fades", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openResources(page);
  await watchMenu(page);
  await openMenu(page);
  await expect(page.locator(".app-menu.v-overlay__content")).toBeVisible();
  await expect.poll(async () => (await samplesOf(page)).length).toBe(4);
  const seen = await samplesOf(page);
  for (const f of seen) expect(f.x).toBe(1);
});

test("@CORE-541 AC6 on a phone the toast after a file replace drops in from the top", async ({ page }) => {
  test.setTimeout(90_000);
  const name = `Motion ${Date.now()}`;
  await openResources(page, E2E_ADMIN_EMAIL);
  await page.getByTestId("library-add").click();
  await page.getByTestId("library-add-input").setInputFiles({ name: "own.pdf", mimeType: "application/pdf", buffer: pdfWithPages(2) });
  await page.getByTestId("library-add-title").locator("input").fill(name);
  await page.getByTestId("library-add-save").click();
  const tile = page.getByTestId("resource-document-tile").filter({ hasText: name });
  await expect(tile).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".notif-hub--mobile")).toHaveCount(1);
  await tile.getByTestId("document-replace-input").setInputFiles({ name: "new.pdf", mimeType: "application/pdf", buffer: pdfWithPages(3) });
  const toast = page.locator(".notif-toast", { has: page.getByRole("button", { name: "Undo" }) });
  await expect(toast).toBeVisible({ timeout: 30_000 });
  // Let the spring settle: mid-flight the toast is still above the screen.
  await page.waitForTimeout(700);
  const { y } = (await toast.boundingBox())!;
  expect(y).toBeGreaterThanOrEqual(0);
  expect(y).toBeLessThan(80);
  await page.screenshot({ path: "test-results/motion-phone-toast.png" });
});

test.describe("on a phone, with a finger", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  /** Real touch input, so the browser's own gesture handling (touch-action) is in play. */
  async function drag(page: Page, x: number, y: number, dx: number, dy: number) {
    const cdp = await page.context().newCDPSession(page);
    const point = (step: number) => [{ x: x + (dx * step) / 5, y: y + (dy * step) / 5 }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(0) });
    for (let step = 1; step <= 5; step++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: point(step) });
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }

  const heightOf = async (page: Page, selector: string) =>
    (await page.locator(selector).first().boundingBox())!.height;

  test("@CORE-541 AC8 @CORE-541 AC10 a toast is swiped away sideways and its buttons fit a finger", async ({ page }) => {
    test.setTimeout(90_000);
    const name = `Swipe ${Date.now()}`;
    await openResources(page, E2E_ADMIN_EMAIL);
    await page.getByTestId("library-add").click();
    await page.getByTestId("library-add-input").setInputFiles({ name: "own.pdf", mimeType: "application/pdf", buffer: pdfWithPages(2) });
    await page.getByTestId("library-add-title").locator("input").fill(name);
    await page.getByTestId("library-add-save").click();
    const tile = page.getByTestId("resource-document-tile").filter({ hasText: name });
    await expect(tile).toBeVisible();

    await tile.getByTestId("document-replace-input").setInputFiles({ name: "new.pdf", mimeType: "application/pdf", buffer: pdfWithPages(3) });
    const toast = page.locator(".notif-toast", { has: page.getByRole("button", { name: "Undo" }) });
    await expect(toast).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(700);
    await page.screenshot({ path: "test-results/motion-phone-toast-touch.png" });
    expect(await heightOf(page, ".notif-toast__action")).toBeGreaterThanOrEqual(44);
    expect(await heightOf(page, ".notif-toast__close")).toBeGreaterThanOrEqual(44);

    const box = (await toast.boundingBox())!;
    // from the text, left of the buttons
    await drag(page, box.x + 90, box.y + box.height / 2, 160, 0);
    await expect(toast).toBeHidden({ timeout: 3_000 });
  });

  test("@CORE-541 AC10 the notification card's buttons fit a finger", async ({ page }) => {
    await openResources(page);
    await page.locator(".notif-center__bell").click();
    await expect(page.locator(".notif-center__toggle-btn").first()).toBeVisible();
    await page.waitForTimeout(700);
    await page.screenshot({ path: "test-results/motion-phone-bell.png" });
    expect(await heightOf(page, ".notif-center__toggle-btn")).toBeGreaterThanOrEqual(44);
  });
});
