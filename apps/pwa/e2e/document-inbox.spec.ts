import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, E2E_EMAIL, e2ePassword } from "./credentials";

/**
 * CORE-484 / CORE-512: the Document inbox view, real API and Postgres, no harness page.
 * CI has no Supabase storage, so the upload itself is proven in the API spec (real database,
 * storage adapter faked) and in InboxView.spec.ts. Here: who reaches the view, and that a refused
 * file never reaches the API. Story: docs/stories/core-512-document-inbox-view.md.
 */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");

async function login(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

test("@CORE-512 AC4 an admin opens the Inbox, a wrong file type is refused and more than 5 files are refused, nothing reaches the API", async ({ page }) => {
  await login(page, E2E_ADMIN_EMAIL);
  await page.goto("/inbox");
  await expect(page.getByTestId("inbox-view")).toBeVisible();
  await expect(page.getByTestId("inbox-empty")).toBeVisible();

  const inboxCalls: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().includes("/api/v1/document-inbox")) inboxCalls.push(r.url());
  });

  await page.getByTestId("inbox-file").setInputFiles({ name: "a.exe", mimeType: "application/x-msdownload", buffer: Buffer.from("x") });
  await expect(page.getByTestId("inbox-rejected")).toHaveText("Only PDF, JPG, PNG and HEIC files are accepted.");

  const pdfs = Array.from({ length: 6 }, (_, i) => ({ name: `f${i}.pdf`, mimeType: "application/pdf", buffer: Buffer.from("%PDF") }));
  await page.getByTestId("inbox-file").setInputFiles(pdfs);
  await expect(page.getByTestId("inbox-rejected")).toHaveText("You can add up to 5 files at once.");
  expect(inboxCalls).toEqual([]);
});

test("@CORE-512 AC6 a rep has no Inbox in the navigation, the search has no inbox line and the route does not open", async ({ page }) => {
  await login(page, E2E_EMAIL);
  await expect(page.getByRole("link", { name: "Document inbox" })).toHaveCount(0);

  await page.getByTestId("gs-trigger").click();
  await expect(page.getByTestId("gs-input")).toBeVisible();
  await expect(page.getByTestId("gs-inbox-line")).toHaveCount(0);
  await page.keyboard.press("Escape");

  await page.goto("/inbox");
  await expect(page.getByTestId("inbox-view")).toHaveCount(0);
});

test("@CORE-512 AC5 the search is only a search: no + button, and the inbox view is reachable from the navigation for an admin", async ({ page }) => {
  await login(page, E2E_ADMIN_EMAIL);
  await page.getByTestId("gs-trigger").click();
  await expect(page.getByTestId("gs-input")).toBeVisible();
  await expect(page.getByTestId("gs-file")).toHaveCount(0);
  await expect(page.getByTestId("gs-inbox")).toHaveCount(0);
  await page.keyboard.press("Escape");

  await page.getByRole("link", { name: "Document inbox" }).first().click();
  await expect(page.getByTestId("inbox-view")).toBeVisible();
});

test("@CORE-546 AC1 the patient search answers a POST body and refuses a GET with the name in the URL, as a logged-in admin", async ({ page }) => {
  const loginResponse = page.waitForResponse((r) => r.url().endsWith("/api/v1/auth/login") && r.request().method() === "POST");
  await login(page, E2E_ADMIN_EMAIL);
  const { token } = (await (await loginResponse).json()) as { token: string };
  const headers = { Authorization: `Bearer ${token}` };
  const viaBody = await page.request.post("/api/v1/document-inbox/patient-search", { data: { q: "ab" }, headers });
  expect(viaBody.status(), await viaBody.text()).toBe(200);
  expect(Array.isArray(await viaBody.json())).toBe(true);
  const viaUrl = await page.request.get("/api/v1/document-inbox/patient-search?q=ab", { headers });
  expect(viaUrl.status()).toBe(404);
});
