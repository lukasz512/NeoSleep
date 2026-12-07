import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

// Real backend, no harness page: tickets are created through the API and moved on the board.
test.skip(({ browserName }) => browserName !== "chromium", "one browser is enough for a data-path check");

/** Logs in through the form and returns the access token (memory-only in the app, so read it off the response). */
async function login(page: Page): Promise<string> {
  const loginResponse = page.waitForResponse((r) => r.url().endsWith("/api/v1/auth/login") && r.request().method() === "POST");
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  const { token } = (await (await loginResponse).json()) as { token: string };
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  return token;
}

async function createBacklogTicket(page: Page, headers: Record<string, string>, title: string): Promise<string> {
  const created = await page.request.post("/api/v1/platform/work/items", { data: { team: "CORE", title, status: "backlog" }, headers });
  expect(created.status(), await created.text()).toBe(201);
  const {
    item: { key },
  } = (await created.json()) as { item: { key: string } };
  return key;
}

async function openBoard(page: Page, key: string): Promise<void> {
  await page.goto("/platform/board");
  await expect(page.getByTestId(`work-card-${key}`)).toBeVisible({ timeout: 20_000 });
}

/** Moves the card one column right with the keyboard, as the board's own shortcut does. */
async function moveRight(page: Page, key: string): Promise<void> {
  await page.getByTestId(`work-card-${key}`).locator("button.work-card__open").focus();
  await page.keyboard.press("]");
}

test("@CORE-405 AC1 hovering a mark on a card names it in a tooltip", async ({ page }) => {
  const headers = { Authorization: `Bearer ${await login(page)}` };
  const key = await createBacklogTicket(page, headers, "E2E tooltip ticket");
  const patched = await page.request.patch(`/api/v1/platform/work/items/${key}`, { data: { priority: 2 }, headers });
  expect(patched.ok()).toBeTruthy();

  await openBoard(page, key);
  const mark = page.getByTestId(`work-card-${key}`).getByTestId("work-card-priority");
  // The real board re-renders cards while it settles (polling, motion); a hover sent before that is lost with the replaced
  // activator, so wait for the network, then move the pointer onto the mark in steps so mouseenter fires on the final node.
  await page.waitForLoadState("networkidle");
  await mark.scrollIntoViewIfNeeded();
  const box = await mark.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(0, 0);
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2, { steps: 8 });
  // Vuetify keeps one hidden tooltip per mark in the DOM, so only the shown one counts.
  // Vuetify marks only the open overlay with .v-overlay--active.
  const shown = page.locator(".v-tooltip.v-overlay--active");
  await expect(shown).toHaveCount(1);
  await expect(shown).toContainText(/priority/i);
});

test("@CORE-405 AC2 a moved card lands in the new column and stays there after a reload", async ({ page }) => {
  const headers = { Authorization: `Bearer ${await login(page)}` };
  const key = await createBacklogTicket(page, headers, "E2E move ticket");

  await openBoard(page, key);
  await moveRight(page, key);
  await expect(page.getByTestId("work-column-to_spec").getByTestId(`work-card-${key}`)).toBeVisible();

  await page.reload();
  await expect(page.getByTestId("work-column-to_spec").getByTestId(`work-card-${key}`)).toBeVisible({ timeout: 20_000 });
});

test("@CORE-405 AC3 with reduced motion a move happens without a transition", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const headers = { Authorization: `Bearer ${await login(page)}` };
  const key = await createBacklogTicket(page, headers, "E2E reduced motion ticket");

  await openBoard(page, key);
  await moveRight(page, key);
  const card = page.getByTestId("work-column-to_spec").getByTestId(`work-card-${key}`);
  await expect(card).toBeVisible();
  // The global reduced-motion rule shrinks durations to 1e-05s (effectively none), not a literal 0s.
  const durations = await card.evaluate((el) => getComputedStyle(el).transitionDuration.split(",").map((d) => parseFloat(d)));
  expect(Math.max(...durations)).toBeLessThan(0.001);
  expect(await card.evaluate((el) => el.className)).not.toMatch(/work-card-(enter|leave|move)-active/);
});

test("@CORE-405 AC4 a move offers Undo that puts the card back, also after a reload", async ({ page }) => {
  const headers = { Authorization: `Bearer ${await login(page)}` };
  const key = await createBacklogTicket(page, headers, "E2E undo ticket");

  await openBoard(page, key);
  await moveRight(page, key);
  const toast = page.getByRole("status").filter({ hasText: key });
  await expect(toast).toBeVisible();
  await toast.getByRole("button").first().click(); // Undo comes before the Dismiss cross
  await expect(page.getByTestId("work-column-backlog").getByTestId(`work-card-${key}`)).toBeVisible();

  await page.reload();
  await expect(page.getByTestId("work-column-backlog").getByTestId(`work-card-${key}`)).toBeVisible({ timeout: 20_000 });
});
