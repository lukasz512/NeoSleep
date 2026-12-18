import { test, expect, type Locator, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/** CORE-592: at phone width the dashboard cards and the board cards are glass like the sheet around them. Real API and Postgres. */
test.skip(({ browserName }) => browserName !== "chromium", "CSS tokens, not browser-engine-dependent");
test.use({ viewport: { width: 390, height: 844 } });

test.beforeEach(async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
});

async function expectGlass(panel: Locator, label: string): Promise<void> {
  await expect(panel, label).toBeVisible({ timeout: 20_000 });
  const style = await panel.evaluate((el) => {
    const cs = getComputedStyle(el);
    // rgba(r, g, b, a) or the color(srgb r g b / a) form that color-mix() computes to.
    const alpha = cs.backgroundColor.match(/,\s*([\d.]+)\)$/)?.[1] ?? cs.backgroundColor.match(/\/\s*([\d.]+)\)$/)?.[1];
    if (alpha === undefined) throw new Error(`unrecognised background colour: ${cs.backgroundColor}`);
    return { blur: cs.backdropFilter, alpha: Number(alpha) };
  });
  expect(style.blur, label).toContain("blur(");
  expect(style.alpha, label).toBeLessThan(1);
}

test("@CORE-592 AC1 the phone dashboard cards are glass, also after a reload", async ({ page }) => {
  await page.goto("/dashboard");
  for (const pass of ["first load", "after reload"]) {
    await expectGlass(page.getByTestId("device-order-reconciliation"), `${pass}: device orders`);
    await expectGlass(page.getByTestId("lab-orders-switch-card"), `${pass}: lab switch`);
    await expectGlass(page.getByTestId("lab-order-sync-card"), `${pass}: lab sync`);
    if (pass === "first load") await page.reload();
  }
});

async function createTicket(page: Page, title: string): Promise<string> {
  await page.goto("/platform/board");
  await expect(page.getByTestId("work-board-list")).toBeVisible({ timeout: 20_000 });
  await page.keyboard.press("n");
  await page.getByTestId("work-item-title").locator("input, textarea").first().fill(title);
  const response = page.waitForResponse((r) => r.url().endsWith("/api/v1/platform/work/items") && r.request().method() === "POST");
  await page.getByTestId("work-item-save").click();
  const { item } = (await (await response).json()) as { item: { key: string } };
  return item.key;
}

test("@CORE-592 AC2 the phone board cards are glass", async ({ page }) => {
  const key = await createTicket(page, `E2E glass card ${Date.now()}`);
  await page.reload();
  await expectGlass(page.getByTestId(`work-card-${key}`), "board card");
});
