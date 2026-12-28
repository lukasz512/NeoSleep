import { test, expect } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

// Real backend, phone width (CORE-595): the shortcut URL, the kept draft and the context line.
test.skip(({ browserName }) => browserName !== "chromium", "one browser is enough for a data-path check");
test.use({ viewport: { width: 390, height: 844 } });

test.beforeEach(async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
});

test("@CORE-584 AC3 @CORE-595 AC1 @CORE-595 AC2 @CORE-595 AC3 the shortcut opens New item, the draft survives a reload, the ticket carries its context", async ({ page }) => {
  const text = `E2E kept draft ${Date.now()}`;
  await page.goto("/platform/board?new=1");
  await expect(page.getByTestId("work-item-dialog")).toBeVisible({ timeout: 20_000 });
  await expect(page).not.toHaveURL(/new=1/);

  await page.getByTestId("work-item-title").locator("textarea").first().fill(text);
  await page.getByTestId("work-item-note").locator("textarea").first().fill(`${text} note`);
  await page.waitForTimeout(700); // the draft is written 400 ms after the last key

  await page.reload();
  // The board registers the "n" shortcut once it has mounted, so press it until the dialog opens.
  await expect(async () => {
    if (!(await page.getByTestId("work-item-dialog").isVisible())) await page.keyboard.press("n");
    await expect(page.getByTestId("work-item-draft-restored")).toBeVisible({ timeout: 1_500 });
  }).toPass({ timeout: 30_000 });
  await expect(page.getByTestId("work-item-title").locator("textarea").first()).toHaveValue(text);

  // A Problem is needed for the context line to be added; the note box fills it when the AI is out.
  await page.getByTestId("work-item-draft").click();
  const created = page.waitForResponse((r) => r.url().endsWith("/api/v1/platform/work/items") && r.request().method() === "POST");
  await page.getByTestId("work-item-save").click();
  const {
    item: { problem },
  } = (await (await created).json()) as { item: { problem: string } };
  expect(problem).toContain("> Context: app ");
  expect(problem).toContain("390x844");

  await page.keyboard.press("Escape");
  await page.keyboard.press("n");
  await expect(page.getByTestId("work-item-draft-restored")).toHaveCount(0);
});
