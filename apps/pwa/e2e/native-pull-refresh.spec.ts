import { test, expect } from "@playwright/test";
import { E2E_EMAIL, e2ePassword } from "./credentials";

/** CORE-761: native-feeling pull to refresh on a phone. Real API and Postgres. Chromium only. */
test.skip(({ browserName }) => browserName !== "chromium", "layout logic only, not browser-engine-dependent");
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

async function openPatients(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto("/patients");
  await expect(page.getByTestId("entity-list-toolbar")).toBeVisible();
}

const touch = (type: string, y: number) =>
  `(() => { const t = new Touch({ identifier: 1, target: document.body, clientX: 195, clientY: ${y} });
  document.dispatchEvent(new TouchEvent("${type}", { touches: "${type}" === "touchend" ? [] : [t], changedTouches: [t], bubbles: true })); })()`;

test("@CORE-761 AC1 the ring fills while pulling and the list reloads on release", async ({ page }) => {
  await openPatients(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.evaluate(touch("touchstart", 200));
  await page.evaluate(touch("touchmove", 245));
  const ring = page.getByTestId("pull-refresh-ring");
  await expect(ring).toBeVisible();
  // The whole sheet (title included) follows the finger, the ring sits above it in the desk gap.
  const sheet = page.locator(".layout-main__inner");
  await expect(sheet).toHaveAttribute("data-pulling", "");
  await page.waitForTimeout(400); // let the 250 ms follow transition finish
  const ringBox = await ring.boundingBox();
  const titleBox = await page.locator(".layout-page-header").first().boundingBox();
  expect(ringBox!.y + ringBox!.height).toBeLessThanOrEqual(titleBox!.y);
  const reloaded = page.waitForRequest((r) => r.url().includes("/api/v1/patient") && r.method() === "GET");
  await page.evaluate(touch("touchmove", 320));
  await page.evaluate(touch("touchend", 320));
  await reloaded;
  await expect(ring).toHaveCount(0);
});

test("@CORE-761 AC2 the area behind the sheet is the app desk colour", async ({ page }) => {
  await openPatients(page);
  const [html, desk] = await page.evaluate(() => {
    const probe = document.createElement("div");
    probe.style.background = "var(--pwa-desk)";
    document.body.appendChild(probe);
    const desk = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return [getComputedStyle(document.documentElement).backgroundColor, desk];
  });
  expect(html).toBe(desk);
});
