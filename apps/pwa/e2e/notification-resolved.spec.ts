import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/**
 * CORE-437: the bell against the real API and Postgres — no harness page. Each run seeds
 * (apps/api/scripts/seed-e2e-notif-visit.ts) one open "patient hasn't confirmed"
 * row for a visit of "Nora E2E Notif". Quick buttons belong to an open visit only: once the
 * visit is cancelled the row says so and loses them, and that still holds after a reload.
 */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");
test.describe.configure({ mode: "serial" });

/** Logs in through the form and returns the access token (memory-only in the app, so read it off the response). */
async function login(page: Page): Promise<string> {
  const loginResponse = page.waitForResponse((r) => r.url().endsWith("/api/v1/auth/login") && r.request().method() === "POST");
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  const { token } = (await (await loginResponse).json()) as { token: string };
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 60_000 });
  return token;
}

/** An open "not confirmed" visit of its own for this run (parallel repeats must not share one). */
function seedOpenVisit(): string {
  const out = execFileSync("pnpm", ["--filter", "@neo/api", "seed:e2e-notif-visit", randomUUID()], {
    cwd: "../..",
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
  const line = out.split("\n").find((l) => l.startsWith("E2E_NOTIF "));
  if (!line) throw new Error(`seed:e2e-notif-visit printed no E2E_NOTIF line:\n${out}`);
  return (JSON.parse(line.slice("E2E_NOTIF ".length)) as { appointmentId: string }).appointmentId;
}

async function openBell(page: Page, appointmentId: string) {
  await page.locator(".notif-center__bell").click();
  await expect(page.getByRole("dialog", { name: "Notifications" })).toBeVisible();
  // Pick the row of the seeded visit by its link, not the newest row for the patient: a reused
  // database holds older seeded rows, and cancelling writes its own "visit cancelled" row.
  return page
    .locator('[data-testid^="notif-row-"]', { has: page.locator(`a[href$="appointment=${appointmentId}"]`) })
    .filter({ hasText: "Not confirmed yet" });
}

test("@CORE-437 AC1 @CORE-437 AC2 an open visit's row has its buttons; once the visit is cancelled the row says why and loses them, after a reload too", async ({ page }) => {
  const appointmentId = seedOpenVisit();
  const token = await login(page);

  let row = await openBell(page, appointmentId);
  await expect(row.locator(".notif-row__action")).toHaveCount(2);

  const cancelled = await page.request.patch(`/api/v1/appointments/${appointmentId}`, {
    headers: { Authorization: `Bearer ${token}` },
    data: { status: "cancelled" },
  });
  expect(cancelled.status()).toBe(200);

  await page.reload();
  row = await openBell(page, appointmentId);
  await expect(row.locator('[data-testid^="notif-resolved-"]')).toHaveText("Visit cancelled");
  await expect(row.locator(".notif-row__action")).toHaveCount(0);
});
