import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

// Real backend, phone width: the report was a ticket typed on a phone that vanished without a word.
// The refused-write and read-only states live in board-create-feedback-states.spec.ts, which answers one request itself.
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

test("@CORE-586 AC3 a created ticket is confirmed with its key and survives a reload", async ({
  page,
}) => {
  await openNewTicket(page, `E2E created ticket ${Date.now()}`);
  const response = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/v1/platform/work/items") &&
      r.request().method() === "POST",
  );
  await page.getByTestId("work-item-save").click();
  const {
    item: { key },
  } = (await (await response).json()) as { item: { key: string } };

  await expect(page.getByText(`Created ${key}.`)).toBeVisible();
  await page.reload();
  await expect(page.getByTestId(`work-card-${key}`)).toBeVisible({
    timeout: 20_000,
  });
});
