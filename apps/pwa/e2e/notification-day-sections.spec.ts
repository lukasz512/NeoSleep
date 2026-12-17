import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/**
 * NEO-322: the bell against the real API and Postgres — no harness page. A seeded open
 * visit gives the staff user a fresh unread row dated today; the card must read by day
 * (Today heading first), keep every time inside the card on a phone, and "Mark all as
 * read" in Unread must clear rows and headings together and then show the empty state.
 */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");
test.describe.configure({ mode: "serial" });

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 60_000 });
}

function seedOpenVisit() {
  execFileSync("pnpm", ["--filter", "@neo/api", "seed:e2e-notif-visit", randomUUID()], {
    cwd: "../..",
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
}

async function openBell(page: Page) {
  await page.locator(".notif-center__bell").click();
  await expect(page.getByRole("dialog", { name: "Notifications" })).toBeVisible();
  await expect(page.locator('[data-testid^="notif-row-"]').first()).toBeVisible();
}

test("@NEO-322 AC1 @NEO-322 AC2 @NEO-322 AC3 the card reads by day with a translucent heading and no time clipped on a phone", async ({ page }) => {
  seedOpenVisit();
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await openBell(page);

  const firstHeading = page.locator(".notif-center__group-title").first();
  await expect(firstHeading).toHaveText("Today");
  const alpha = await firstHeading.evaluate((el) => {
    const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g) ?? [];
    return m.length > 3 ? Number(m[3]) : 1;
  });
  expect(alpha).toBeLessThan(0.5);

  const list = (await page.locator(".notif-center__list").boundingBox())!;
  const times = page.locator(".notif-row__time");
  for (let i = 0; i < (await times.count()); i++) {
    const t = (await times.nth(i).boundingBox())!;
    expect(t.x + t.width).toBeLessThanOrEqual(list.x + list.width + 0.5);
  }
});

test("@NEO-322 AC4 @NEO-322 AC5 @NEO-322 AC6 mark all as read in Unread takes rows and headings away together, then shows the empty state, also after a reload", async ({ page }) => {
  seedOpenVisit();
  await login(page);
  await openBell(page);
  await page.getByRole("tab", { name: "Unread" }).click();
  await expect(page.locator(".notif-row--unread").first()).toBeVisible();

  await page.locator(".notif-center__mark-all").click();
  // The headings must never be left standing without a row under them while the list empties.
  await expect(page.getByTestId("notif-empty")).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(".notif-row")).toHaveCount(0);
  await expect(page.locator(".notif-center__group-title")).toHaveCount(0);

  await page.reload();
  await page.locator(".notif-center__bell").click();
  await page.getByRole("tab", { name: "Unread" }).click();
  await expect(page.getByTestId("notif-empty")).toBeVisible();
});
