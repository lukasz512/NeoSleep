import { test, expect } from "@playwright/test";
import { E2E_EMAIL, e2ePassword } from "./credentials";

/** CORE-676: phone UX batch 2. Real API and Postgres. Chromium only. */
test.skip(({ browserName }) => browserName !== "chromium", "layout logic only, not browser-engine-dependent");
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

async function signIn(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

test("@CORE-676 AC1 pulling a list down from the top reloads it", async ({ page }) => {
  await signIn(page);
  await page.goto("/patients");
  await expect(page.getByTestId("entity-list-toolbar")).toBeVisible();
  const reloaded = page.waitForRequest((r) => r.url().includes("/api/v1/patient") && r.method() === "GET");
  await page.evaluate(() => {
    const touch = (y: number) => new Touch({ identifier: 1, target: document.body, clientX: 195, clientY: y });
    const fire = (type: string, y: number) =>
      document.dispatchEvent(new TouchEvent(type, { touches: type === "touchend" ? [] : [touch(y)], changedTouches: [touch(y)], bubbles: true }));
    window.scrollTo(0, 0);
    fire("touchstart", 200);
    fire("touchmove", 320);
    fire("touchend", 320);
  });
  await reloaded;
});

test("@CORE-676 AC2 reduced motion turns page transitions off", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signIn(page);
  const reduced = await page.evaluate(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  expect(reduced).toBe(true);
  await page.goto("/patients");
  await expect(page.locator("html[data-page-transition]")).toHaveCount(0);
});
