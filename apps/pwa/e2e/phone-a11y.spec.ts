import { test, expect } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/** CORE-562: real API + Postgres; a phone-width admin opens a patient with the keyboard only. */
test.skip(
  ({ browserName }) => browserName !== "chromium",
  "app logic only, not browser-engine-dependent",
);

test("@CORE-562 AC1 AC2 a patient card opens with the keyboard and the new screen is named and focused", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));

  await page.goto("/patients");
  const card = page.locator("button.app-entity-list__card-title").first();
  await expect(card).toBeVisible({ timeout: 30_000 });
  await expect(page).toHaveTitle(/^Patients · /);
  const name = (await card.innerText()).trim();

  await card.focus();
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/patients\/[^/]+$/);
  await expect(page).toHaveTitle(new RegExp(` · Patients · `));
  expect(await page.title()).toContain(name.split(" ").at(-1) ?? name);
  await expect(page.locator("#main-content")).toBeFocused();
});
