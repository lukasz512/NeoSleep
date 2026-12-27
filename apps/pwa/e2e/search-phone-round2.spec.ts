import { test, expect } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/** CORE-664: the phone search, round 2. Real API and Postgres, no harness page. App logic: chromium only. */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");

test("@CORE-664 AC1 AC2 AC3 AC4 AC5 neutral at rest, glow while loading, counts, recent searches, chips, marks", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 760 });
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.getByTestId("gs-trigger").click();

  const input = page.getByTestId("gs-input");
  const ringOpacity = (): Promise<string> => page.locator(".gs-box").evaluate((el) => getComputedStyle(el, "::before").opacity);
  await expect(input).toBeVisible();
  await page.waitForTimeout(600);
  expect(await ringOpacity()).toBe("0");
  await page.screenshot({ path: process.env.SHOT_IDLE ?? test.info().outputPath("idle.png") });

  // AC1: hold the search response, the ring lights up, then fades out once the results are in.
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => (release = resolve));
  // A delay only: the request still goes on to the real API.
  const SEARCH_URL = "**/v1/search";
  await page.route(SEARCH_URL, async (route) => {
    await held;
    await route.continue();
  });
  await input.fill("E2E");
  await expect.poll(ringOpacity).toBe("1");
  await page.screenshot({ path: process.env.SHOT_BUSY ?? test.info().outputPath("busy.png") });
  release();
  await expect(page.getByTestId("gs-group-patient")).toBeVisible();
  await expect.poll(ringOpacity).toBe("0");

  // AC2 + AC5: header with count above its rows, matched text marked.
  await expect(page.getByTestId("gs-group-count-patient")).toHaveText(/^\d+$/);
  await expect(page.locator('[data-testid^="gs-option-patient-"] mark').first()).toHaveText(/e2e/i);

  // AC4: chips narrow the list to one type and back.
  const chips = page.getByTestId("gs-chips");
  await expect(chips).toBeVisible();
  await page.waitForTimeout(900);
  await page.screenshot({ path: process.env.SHOT_RESULTS ?? test.info().outputPath("results.png") });
  await chips.locator("button").first().click();
  await expect(page.locator('[data-testid^="gs-group-"]:not([data-testid^="gs-group-count"])')).toHaveCount(1);
  await chips.locator("button").first().click();
  expect(await page.locator('[data-testid^="gs-group-"]:not([data-testid^="gs-group-count"])').count()).toBeGreaterThan(1);

  // AC3: opening a result remembers the search; reopening lists it and a tap fills the field.
  await page.locator('[data-testid^="gs-option-patient-"]').first().click();
  await page.waitForURL("**/patients/**");
  await page.getByTestId("gs-trigger").click();
  await page.waitForTimeout(600);
  const term = page.locator('[data-testid^="gs-option-term-"]').filter({ hasText: "E2E" });
  await expect(term).toBeVisible();
  await page.screenshot({ path: process.env.SHOT_RECENT ?? test.info().outputPath("recent.png") });
  await term.click();
  await expect(input).toHaveValue("E2E");

  // The history is kept on the device: it is still there after a reload.
  await page.reload();
  await page.getByTestId("gs-trigger").click();
  await expect(page.locator('[data-testid^="gs-option-term-"]').filter({ hasText: "E2E" })).toBeVisible();
});

test("@CORE-664 AC8 the Ask AI panel glows while the answer is on its way", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 760 });
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.getByTestId("gs-trigger").click();

  const ringOpacity = (): Promise<string> => page.locator(".gs-ai").evaluate((el) => getComputedStyle(el, "::before").opacity);
  // Hold the real AI request for a moment (a delay only, the real API still answers).
  const AI_URL = "**/v1/ai/chat";
  await page.route(AI_URL, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await page.getByTestId("gs-input").fill("E2E");
  await expect(page.locator('[data-testid^="gs-option-patient-"]').first()).toBeVisible();
  await page.waitForTimeout(900); // the rows settle while results arrive
  await page.getByTestId("gs-ai-entry").click();
  await expect(page.getByTestId("gs-ai-panel")).toBeVisible();
  await expect.poll(ringOpacity).toBe("1");
  await page.screenshot({ path: process.env.SHOT_AI ?? test.info().outputPath("ai-busy.png") });
  await expect.poll(ringOpacity, { timeout: 15000 }).toBe("0");
});
