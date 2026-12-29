import { test, expect } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

// Real backend, phone width. The e2e API runs without an AI key (playwright.config.ts), so this exercises the
// graceful path end to end: dictate -> the AI is out -> the note still lands in Problem -> Create -> it survives a reload.
// A successful draft (AC1) is proven in workBoardDraft.spec.ts with the provider call stubbed.
test.skip(
  ({ browserName }) => browserName !== "chromium",
  "one browser is enough for a data-path check",
);
test.use({ viewport: { width: 390, height: 844 } });

test.beforeEach(async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
});

test("@CORE-588 AC2 AC3 AC6 a dictated note survives an unavailable AI and becomes a ticket after a reload", async ({
  page,
}) => {
  const note = `E2E dictated note ${Date.now()} the sheet will not close`;
  await page.goto("/platform/board");
  await expect(page.getByTestId("work-board-list")).toBeVisible({
    timeout: 20_000,
  });
  await page.keyboard.press("n");

  await page
    .getByTestId("work-item-note")
    .locator("textarea")
    .first()
    .fill(note);
  await page.getByTestId("work-item-draft").click();
  const failure = page.getByTestId("work-item-draft-failure");
  await expect(failure).toBeVisible();
  // AC6: no key on this server, so the alert says the AI is not set up, not a generic "we've been notified".
  await expect(failure).toContainText("The AI is not set up on this server");
  await expect(failure).not.toContainText("notified");
  await expect(
    page.getByTestId("work-item-title").locator("textarea").first(),
  ).toHaveValue(note.slice(0, 80));

  const created = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/v1/platform/work/items") &&
      r.request().method() === "POST",
  );
  await page.getByTestId("work-item-save").click();
  const {
    item: { key, problem },
  } = (await (await created).json()) as {
    item: { key: string; problem: string };
  };
  expect(problem.startsWith(note)).toBe(true); // CORE-595 adds the context line under it
  expect(problem).toContain("> Context: app ");

  await page.reload();
  await expect(page.getByTestId(`work-card-${key}`)).toBeVisible({
    timeout: 20_000,
  });
});
