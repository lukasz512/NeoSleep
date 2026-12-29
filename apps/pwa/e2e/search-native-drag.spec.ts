import { test, expect } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/** CORE-773: phone search is a native-feeling sheet. Real API and Postgres, no harness page. */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");
test.use({ hasTouch: true, viewport: { width: 390, height: 760 } });

const touch = (type: string, x: number, y: number, target: string) => `(() => {
  const el = document.querySelector(${JSON.stringify(target)});
  const t = new Touch({ identifier: 1, target: el, clientX: ${x}, clientY: ${y} });
  const ev = new TouchEvent("${type}", { touches: "${type}" === "touchend" ? [] : [t], changedTouches: [t], bubbles: true, cancelable: true });
  el.dispatchEvent(ev);
  return ev.defaultPrevented;
})()`;

async function openSearch(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.getByTestId("gs-trigger").click();
  await expect(page.getByTestId("gs-input")).toBeVisible();
  await page.waitForTimeout(600);
}

test("@CORE-773 AC1 the page behind the search does not scroll", async ({ page }) => {
  await openSearch(page);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe("hidden");
  await page.evaluate(touch("touchstart", 200, 300, '[data-testid="gs-scrim"]'));
  const prevented = await page.evaluate(touch("touchmove", 200, 240, '[data-testid="gs-scrim"]'));
  expect(prevented).toBe(true);
  await page.evaluate(touch("touchend", 200, 240, '[data-testid="gs-scrim"]'));
});

test("@CORE-773 AC2 dragging down on the backdrop follows the finger and closes the search", async ({ page }) => {
  await openSearch(page);
  const scrim = '[data-testid="gs-scrim"]';
  await page.screenshot({ path: "../../docs/worker-screenshots/CORE-773/open.png" });
  await page.evaluate(touch("touchstart", 200, 200, scrim));
  await page.evaluate(touch("touchmove", 200, 240, scrim));
  await page.evaluate(touch("touchmove", 200, 330, scrim));
  const moved = await page.evaluate(() => document.querySelector<HTMLElement>(".gs-panel")!.style.transform);
  expect(moved).toContain("translateY(130px)");
  await page.screenshot({ path: "../../docs/worker-screenshots/CORE-773/dragging.png" });
  await page.evaluate(touch("touchend", 200, 330, scrim));
  await expect(page.getByTestId("gs-input")).toHaveCount(0);
});
