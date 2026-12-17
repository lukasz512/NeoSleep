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

/** Records the menu panel on every frame from the moment it exists. */
async function watchMenu(page: Page) {
  await page.evaluate(() => {
    const frames: { x: number; y: number; label: number; leaving: boolean; blur: string }[] = [];
    (window as unknown as { __frames: typeof frames }).__frames = frames;
    const tick = () => {
      const panel = document.querySelector<HTMLElement>(".app-menu.v-overlay__content");
      const label = panel?.querySelector<HTMLElement>(".v-list-item__content");
      if (panel && label && panel.offsetParent) {
        const style = getComputedStyle(panel);
        const matrix = new DOMMatrix(style.transform === "none" ? undefined : style.transform);
        let opacity = 1;
        for (let el: HTMLElement | null = label; el && el !== panel; el = el.parentElement) {
          opacity *= Number(getComputedStyle(el).opacity);
        }
        frames.push({ x: matrix.a, y: matrix.d, label: opacity, leaving: panel.className.includes("leave"), blur: style.backdropFilter });
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

const frames = (page: Page) =>
  page.evaluate(() => (window as unknown as { __frames: { x: number; y: number; label: number; leaving: boolean; blur: string }[] }).__frames);

const openMenu = (page: Page) =>
  page.getByTestId("resource-document-tile").first().getByTestId("document-menu").click();

test("@CORE-541 AC1 @CORE-541 AC2 a context menu grows evenly with its labels, and leaves the same way", async ({ page }) => {
  await openResources(page);
  await watchMenu(page);
  await openMenu(page);
  await expect(page.locator(".app-menu.v-overlay__content")).toBeVisible();
  await page.waitForTimeout(600);
  await page.keyboard.press("Escape");
  await expect(page.locator(".app-menu.v-overlay__content")).toBeHidden();

  const seen = await frames(page);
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
  await page.waitForTimeout(400);
  const seen = await frames(page);
  expect(seen.length).toBeGreaterThan(0);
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
