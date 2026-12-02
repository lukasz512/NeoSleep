import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

// Real backend, no harness page: 30 closed tickets are created through the API and read on the board (CORE-195).
test.skip(({ browserName }) => browserName !== "chromium", "one browser is enough for a data-path check");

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

test("@CORE-195 AC9 closed columns are folded with their count, load only when opened, 25 at a time", async ({ page }) => {
  const headers = { Authorization: `Bearer ${await login(page)}` };
  // A label of its own keeps the count exact however many tickets other specs left on the board.
  const label = `pg${Date.now().toString(36)}`;
  for (let n = 0; n < 30; n += 1) {
    const created = await page.request.post("/api/v1/platform/work/items", {
      data: { team: "CORE", title: `E2E closed ${n}`, status: "backlog", labels: [label] },
      headers,
    });
    expect(created.status(), await created.text()).toBe(201);
    const {
      item: { key },
    } = (await created.json()) as { item: { key: string } };
    const closed = await page.request.patch(`/api/v1/platform/work/items/${key}`, { data: { status: "canceled" }, headers });
    expect(closed.ok(), await closed.text()).toBeTruthy();
  }

  await page.goto(`/platform/board?labels=${label}`);
  const cards = page.getByTestId("work-column-canceled").locator("article");
  // The closed column is visible but folded: its count shows, no ticket was fetched.
  await expect(page.getByTestId("work-column-backlog")).toBeVisible({ timeout: 20_000 });
  const column = page.getByTestId("work-column-canceled");
  await expect(column).toBeVisible();
  await expect(column).toHaveClass(/work-columns__column--folded/);
  await expect(column.locator(".work-columns__count")).toHaveText("30");
  await expect(cards).toHaveCount(0);

  await column.click();
  await expect(cards).toHaveCount(25);

  await page.getByTestId("work-column-canceled").getByTestId("work-board-more").click();
  await expect(cards).toHaveCount(30);
  await expect(page.getByTestId("work-column-canceled").getByTestId("work-board-more")).toHaveCount(0);
});
