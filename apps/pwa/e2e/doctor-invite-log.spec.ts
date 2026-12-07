import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/**
 * NEO-273: the doctor invite dialog against the real API and Postgres — no harness
 * page, no stubbed /api. Each test creates its own doctor through the API (repeat-safe). Without a Resend
 * key the mail is only logged, but the email_send row is written all the same.
 * App logic, not engine-dependent: chromium only.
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
  // The login response already set the session cookie; waiting for the post-login landing page would
  // only wait on a cold Vite compile of a page this spec never uses (the warm-up covers the rep's /leads).
  return token;
}

/** A doctor nobody has invited yet, made through the API, so every run (and every --repeat-each pass) starts with an empty log and no cooldown. */
async function freshInvitee(page: Page, token: string): Promise<string> {
  const created = await page.request.post("/api/v1/practitioner", {
    data: {
      first_name: "Ivan",
      last_name: "E2E Invitee",
      email: `e2e-invitee-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@neosleepcare.com`,
      phone: "+52 55 0000 0001",
      country_code: "MX",
    },
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(created.status(), await created.text()).toBe(201);
  return ((await created.json()) as { id: string }).id;
}

test("@NEO-273 AC1 AC2 AC3 sending an invite shows it in the log, then the send button waits out the cooldown", async ({ page }) => {
  test.setTimeout(90_000);
  const inviteeId = await freshInvitee(page, await login(page));
  await page.goto(`/hcp/${inviteeId}`);
  await page.getByRole("button", { name: "Training finished — activate" }).click({ timeout: 45_000 });

  // AC1: opening the dialog sends nothing and shows the (still empty) log.
  await expect(page.getByTestId("invite-empty")).toBeVisible();

  // AC2: an explicit send adds a row to the log.
  const sent = page.waitForResponse((r) => r.url().endsWith(`/practitioner/${inviteeId}/activate`) && r.request().method() === "POST");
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
  const token = await login(page);
  const inviteeId = await freshInvitee(page, token);
  const invite = await page.request.post(`/api/v1/practitioner/${inviteeId}/activate`, { headers: { Authorization: `Bearer ${token}` } });
  expect(invite.status(), await invite.text()).toBe(200);
  await page.goto(`/hcp/${inviteeId}`);
  const activate = page.getByRole("button", { name: /Training finished — activate|Resend invite/ });
  await expect(activate).toBeVisible({ timeout: 45_000 });
  await page.reload();
  await expect(activate).toBeVisible({ timeout: 45_000 });
  await activate.click();

  // The invite sent by the previous test is read back from the database, with its status chip.
  const row = page.getByTestId("invite-row-sent");
  await expect(row).toBeVisible({ timeout: 15_000 });
  await expect(row).toContainText("Sent");
  // A sent-only email never claims it was or was not read.
  await expect(row).not.toContainText(/unread|not read/i);
});
