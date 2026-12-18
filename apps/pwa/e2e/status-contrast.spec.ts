import { test, expect } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/** CORE-550: real API + Postgres login, then read the colors the running app paints. */
test.skip(
  ({ browserName }) => browserName !== "chromium",
  "app logic only, not browser-engine-dependent",
);

test("@CORE-550 AC3 status text takes the ink color in the running app", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await expect(page.locator(".v-application")).toBeVisible({ timeout: 30_000 });
  const colors = await page.evaluate(() => {
    const probe = document.createElement("span");
    probe.className = "text-warning";
    document.querySelector(".v-application")!.appendChild(probe);
    const painted = getComputedStyle(probe).color;
    probe.style.setProperty("color", "rgb(var(--v-theme-warning-ink))", "important");
    return { painted, ink: getComputedStyle(probe).color };
  });
  expect(colors.painted).toBe(colors.ink);
  expect(colors.painted).not.toBe("rgb(251, 140, 0)");
});
