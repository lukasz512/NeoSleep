import { test, expect } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/** CORE-557: the phone search. Real API and Postgres, no harness page. App logic: chromium only. */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");

test("@CORE-557 AC1 AC2 AC3 AC4 the field is at the bottom, results above it, pills open their page", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 760 });
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.getByTestId("gs-trigger").click();

  const input = page.getByTestId("gs-input");
  const pill = page.getByTestId("gs-action-book-appointment");
  await expect(input).toBeVisible();
  await page.waitForTimeout(600); // the slide-in from below
  await expect.poll(async () => (await input.boundingBox())!.y).toBeGreaterThan(650);
  expect((await input.boundingBox())!.y).toBeLessThan(760);
  expect((await pill.boundingBox())!.y).toBeLessThan((await input.boundingBox())!.y);
  // Nothing, the app's bottom menu included, may cover the field.
  const box = (await input.boundingBox())!;
  const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.getAttribute("data-testid"), [box.x + box.width / 2, box.y + box.height / 2]);
  expect(hit).toBe("gs-input");
  // CORE-664: at rest the field is neutral, the ring is there but invisible.
  await expect(page.locator(".gs-box")).not.toHaveCSS("background-image", /conic-gradient/);

  await input.fill("E2E");
  const ai = page.getByTestId("gs-ai-entry");
  await expect(ai).toBeVisible();
  const last = page.getByRole("option").last();
  await expect(last).toHaveAttribute("data-testid", /^gs-option-patient-/);
  expect((await ai.boundingBox())!.y).toBeLessThan((await last.boundingBox())!.y);
  expect((await last.boundingBox())!.y).toBeLessThan((await input.boundingBox())!.y);

  await page.waitForTimeout(900); // row entrance animation, so the picture shows the rows
  await page.screenshot({ path: process.env.SHOT_RESULTS ?? test.info().outputPath("results.png") });
  await input.fill("");
  await expect(pill).toBeVisible();
  await page.waitForTimeout(900);
  await page.screenshot({ path: process.env.SHOT_EMPTY ?? test.info().outputPath("empty.png") });
  await pill.click();
  await page.waitForURL("**/calendar");
});
