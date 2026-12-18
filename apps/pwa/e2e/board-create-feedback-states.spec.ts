import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

// Phone width: the report was a ticket typed on a phone that vanished without a word. Not a real-backend spec: the dev board's
// read-only mode cannot be switched on per test, so these answer one request the way the frozen API does.
test.skip(
  ({ browserName }) => browserName !== "chromium",
  "one browser is enough for a data-path check",
);
test.use({ viewport: { width: 390, height: 844 } });

async function openNewTicket(page: Page, title: string): Promise<void> {
  await page.goto("/platform/board");
  await expect(page.getByTestId("work-board-list")).toBeVisible({
    timeout: 20_000,
  });
  await page.keyboard.press("n");
  await page
    .getByTestId("work-item-title")
    .locator("input, textarea")
    .first()
    .fill(title);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
});

test("@CORE-586 AC1 a refused create says why and keeps the typed text", async ({
  page,
}) => {
  await page.route("**/api/v1/platform/work/items", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({
          status: 503,
          json: {
            error: "The board is read-only.",
            code: "WORK_BOARD_READ_ONLY",
          },
        })
      : route.continue(),
  );
  await openNewTicket(page, "E2E refused ticket");
  await page.getByTestId("work-item-save").click();

  await expect(page.getByTestId("work-item-save-failure")).toContainText(
    "The ticket was not created.",
  );
  await expect(
    page.getByTestId("work-item-title").locator("input, textarea").first(),
  ).toHaveValue("E2E refused ticket");
});

test("@CORE-586 AC2 a read-only board says so before typing and links to the live board", async ({
  page,
}) => {
  await page.route("**/api/v1/platform/work/teams", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...((await response.json()) as object), read_only: true },
    });
  });
  await page.goto("/platform/board");

  const notice = page.getByTestId("work-board-read-only");
  await expect(notice).toBeVisible({ timeout: 20_000 });
  await expect(notice.getByRole("link")).toHaveAttribute(
    "href",
    "https://pwa.neosleepcare.com/platform/board",
  );
});
