import { test, expect } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/** CORE-592: dashboard panels carry the liquid glass at phone width. Real API and Postgres. Chromium only. */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");
test.use({ viewport: { width: 390, height: 844 } });

test("@CORE-592 AC2 dashboard panels blur their backdrop and have the glass edge", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto("/dashboard");
  const panel = page.getByTestId("lab-orders-switch-card");
  await expect(panel).toBeVisible();
  const edge = await page.evaluate(() => {
    const probe = document.createElement("i");
    probe.style.color = "var(--glass-edge)";
    document.body.appendChild(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return c;
  });
  const style = await panel.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { blur: cs.backdropFilter || cs.getPropertyValue("-webkit-backdrop-filter"), border: cs.borderTopColor };
  });
  expect(style.blur).toContain("blur");
  expect(style.border).toBe(edge);
  await panel.scrollIntoViewIfNeeded();
  await page.waitForTimeout(4000); // let the entry splash clear for the screenshot
  await page.screenshot({ path: "../../docs/worker-screenshots/CORE-592/after-390-dashboard.png" });
});
