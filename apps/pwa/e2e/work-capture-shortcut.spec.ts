import { test, expect } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

// Real backend, phone width: issue a create-only token, then post like the Apple Shortcut does.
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

test("@CORE-589 AC1 @CORE-589 AC2 @CORE-589 AC5 a phone token shows the Shortcut steps and its capture lands in Backlog", async ({
  page,
  request,
}) => {
  await page.goto("/platform/board");
  await expect(page.getByTestId("work-board-list")).toBeVisible({
    timeout: 20_000,
  });
  // On a phone the tokens button lives in the filters sheet.
  await page.getByTestId("work-board-filters-open").first().click();
  await page.getByTestId("work-board-tokens").click();
  await page
    .getByTestId("work-token-name")
    .locator("input")
    .fill(`E2E phone ${Date.now()}`);
  await page.getByTestId("work-token-phone").locator("input").check();
  await page.getByTestId("work-token-create").click();

  // The <code> element only: the block's own text runs on into the Copy button's label.
  const token = (await page
    .getByTestId("work-token-plaintext")
    .locator("code")
    .textContent())!.trim();
  expect(token).toMatch(/^nbc_/);
  await expect(page.getByTestId("work-shortcut-endpoint")).toContainText(
    "/api/v1/work-capture",
  );
  await expect(page.getByTestId("work-token-shortcut")).toContainText(
    "X-Capture-Token",
  );

  const res = await request.post("/api/v1/work-capture", {
    headers: { "X-Capture-Token": token },
    multipart: {
      text: `E2E phone capture ${Date.now()}`,
      file: {
        name: "shot.png",
        mimeType: "image/png",
        buffer: Buffer.from("iVBORw0KGgo=", "base64"),
      },
    },
  });
  expect(res.status()).toBe(201);
  const { key } = (await res.json()) as { key: string };
  await page.goto("/platform/board");
  await expect(page.getByTestId(`work-card-${key}`)).toBeVisible({
    timeout: 20_000,
  });
});
