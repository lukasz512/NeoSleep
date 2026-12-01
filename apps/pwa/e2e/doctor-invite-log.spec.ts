import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/**
 * NEO-273: the doctor invite dialog against the real API and Postgres — no harness
 * page, no stubbed /api. The doctor still to be invited is seeded by
 * apps/api/scripts/seed-e2e-user.ts (global-setup hands over the id). Without a Resend
 * key the mail is only logged, but the email_send row is written all the same.
 * App logic, not engine-dependent: chromium only.
 */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");
test.describe.configure({ mode: "serial" });

function inviteeId(): string {
  const id = process.env.E2E_INVITEE_ID;
  if (!id) throw new Error("E2E_INVITEE_ID is unset — globalSetup did not seed the invitee");
  return id;
}

async function login(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

test("@NEO-273 AC1 AC2 AC3 sending an invite shows it in the log, then the send button waits out the cooldown", async ({ page }) => {
  await login(page);
  await page.goto(`/hcp/${inviteeId()}`);
  await page.getByRole("button", { name: "Training finished — activate" }).click();

  // AC1: opening the dialog sends nothing and shows the (still empty) log.
  await expect(page.getByTestId("invite-empty")).toBeVisible();

  // AC2: an explicit send adds a row to the log.
  const sent = page.waitForResponse((r) => r.url().endsWith(`/practitioner/${inviteeId()}/activate`) && r.request().method() === "POST");
  await page.getByTestId("invite-send").click();
  expect((await sent).status()).toBe(200);
  await expect(page.getByTestId("invite-row-sent")).toBeVisible();

  // AC3: a second send straight away is held back by the cooldown.
  await expect(page.getByTestId("invite-cooldown")).toBeVisible();
  await expect(page.getByTestId("invite-send")).toBeDisabled();
});

test("@NEO-280 AC8 the doctor's email log survives a reload and shows the delivery status chip", async ({ page }) => {
  // A cold Vite dev server compiles the doctor page on first hit, and the reload below
  // re-runs the session check against it: give both the same room as the warm-up.
  test.setTimeout(90_000);
  await login(page);
  await page.goto(`/hcp/${inviteeId()}`);
  const activate = page.getByRole("button", { name: /Training finished — activate|Resend invite/ });
  await expect(activate).toBeVisible({ timeout: 45_000 });
  await page.reload();
  await expect(activate).toBeVisible({ timeout: 45_000 });
  await activate.click();

  // The invite sent by the previous test is read back from the database, with its status chip.
  const row = page.getByTestId("invite-row-sent");
  await expect(row).toBeVisible();
  await expect(row).toContainText("Sent");
  // A sent-only email never claims it was or was not read.
  await expect(row).not.toContainText(/unread|not read/i);
});
