import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, E2E_EMAIL, e2ePassword } from "./credentials";

/**
 * CORE-484: the file inbox in the global search, real API and Postgres, no harness page.
 * CI has no Supabase storage, so the upload itself is proven in the API spec (real database,
 * storage adapter faked) and in GlobalSearchInbox.spec.ts. Here: who gets the entry points,
 * and that a refused file never reaches the API.
 */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");

async function login(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

test("@CORE-484 AC2 an admin sees the + button in the search, also after a reload, and a wrong file type is refused", async ({ page }) => {
  await login(page, E2E_ADMIN_EMAIL);
  await page.reload();
  await page.getByTestId("gs-trigger").click();
  await expect(page.getByTestId("gs-add")).toBeVisible();

  const inboxCalls: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().includes("/api/v1/document-inbox")) inboxCalls.push(r.url());
  });
  await page.getByTestId("gs-file").setInputFiles({ name: "a.exe", mimeType: "application/x-msdownload", buffer: Buffer.from("x") });
  await expect(page.getByTestId("gs-inbox-rejected")).toHaveText("Only PDF, JPG, PNG and HEIC files are accepted.");
  expect(inboxCalls).toEqual([]);
});

test("@CORE-484 AC1 a rep has no + button and a dropped file does not open the search", async ({ page }) => {
  await login(page, E2E_EMAIL);
  await page.getByTestId("gs-trigger").click();
  await expect(page.getByTestId("gs-input")).toBeVisible();
  await expect(page.getByTestId("gs-add")).toHaveCount(0);
  await page.keyboard.press("Escape");

  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.items.add(new File(["%PDF"], "Jan_Kowalski.pdf", { type: "application/pdf" }));
    window.dispatchEvent(new DragEvent("drop", { dataTransfer: dt, cancelable: true }));
  });
  await expect(page.getByTestId("gs-inbox")).toHaveCount(0);
});
