import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/**
 * CORE-519: an HTML deck is created, imported, edited, previewed, exported to PDF and presented from inside
 * the app, against the real API and Postgres (no harness page, no stubbed /api).
 */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");
test.describe.configure({ mode: "serial" });

const SOURCE = `<style>section{background:#0a1f24;color:#fff;padding:96px}</style>
<section><h1>Alpha slide</h1><aside>alpha note</aside></section>
<section><h1>Beta slide</h1></section>`;

const title = `Editor deck ${Date.now()}`;

async function login(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

function card(page: Page, name: string) {
  return page.locator(".view-presentations__card", { hasText: name });
}

test("@CORE-519 AC4 admin creates a deck in the app, sees the preview, and presents it", async ({ page }) => {
  test.setTimeout(90_000);
  await login(page, E2E_ADMIN_EMAIL);
  await page.goto("/presentations");
  await page.locator('[data-testid^="presentation-new-deck"]').first().click();

  await expect(page.getByTestId("deck-preview-empty")).toBeVisible();
  await page.getByTestId("deck-title").locator("input").fill(title);
  await page.getByTestId("deck-source").locator("textarea:not([aria-hidden])").fill(SOURCE);
  await expect(page.getByTestId("deck-preview-position")).toContainText("1");
  await page.getByTestId("deck-save").click();

  await expect(card(page, title)).toBeVisible({ timeout: 30_000 });
  await card(page, title).getByTestId("presentation-present").click();
  await expect(page.getByTestId("presenter-html").locator("h1")).toHaveText("Alpha slide", { timeout: 30_000 });
});

test("@CORE-519 AC4 admin edits the slide HTML, saves, and the change survives a reload", async ({ page }) => {
  test.setTimeout(90_000);
  await login(page, E2E_ADMIN_EMAIL);
  await page.goto("/presentations");
  await card(page, title).getByTestId("presentation-edit-deck").click();
  const source = page.getByTestId("deck-source").locator("textarea:not([aria-hidden])");
  await expect(source).toHaveValue(/Alpha slide/);
  await source.fill(SOURCE.replace("Alpha slide", "Edited alpha"));
  await page.getByTestId("deck-save").click();
  await expect(page.getByTestId("deck-editor")).toBeHidden();

  await page.reload();
  await card(page, title).getByTestId("presentation-present").click();
  await expect(page.getByTestId("presenter-html").locator("h1")).toHaveText("Edited alpha", { timeout: 30_000 });
});

test("@CORE-519 AC5 admin imports deck parts with an image and the slides arrive with the image inlined", async ({ page }) => {
  test.setTimeout(90_000);
  await login(page, E2E_ADMIN_EMAIL);
  await page.goto("/presentations");
  await page.locator('[data-testid^="presentation-new-deck"]').first().click();
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  await page.getByTestId("deck-import-input").setInputFiles([
    { name: "deck.css", mimeType: "text/css", buffer: Buffer.from("section{background:#123;color:#fff}") },
    { name: "deck.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ slides: ["b.html", "a.html"] })) },
    { name: "a.html", mimeType: "text/html", buffer: Buffer.from('<section><h1>From A</h1><img src="/_blob/hero.png"></section>') },
    { name: "b.html", mimeType: "text/html", buffer: Buffer.from("<section><h1>From B</h1></section>") },
    { name: "hero.png", mimeType: "image/png", buffer: png },
  ]);
  const source = page.getByTestId("deck-source").locator("textarea:not([aria-hidden])");
  await expect(source).toHaveValue(/data:image\/png;base64/);
  await expect(page.getByTestId("deck-preview-position")).toContainText("2");
  const value = await source.inputValue();
  expect(value.indexOf("From B")).toBeLessThan(value.indexOf("From A"));
});

test("@CORE-519 AC6 admin exports the deck to PDF: one landscape page per slide", async ({ page }) => {
  test.setTimeout(90_000);
  await login(page, E2E_ADMIN_EMAIL);
  await page.goto("/presentations");
  await card(page, title).getByTestId("presentation-edit-deck").click();
  await expect(page.getByTestId("deck-source").locator("textarea:not([aria-hidden])")).toHaveValue(/Edited alpha/);
  await page.getByTestId("deck-export-pdf").click();
  const frame = page.locator("iframe[srcdoc]");
  await expect(frame).toHaveCount(1);
  const doc = (await frame.getAttribute("srcdoc")) ?? "";
  expect((doc.match(/class="page"/g) ?? []).length).toBe(2);
  expect(doc).toContain("@page{size:1920px 1080px;margin:0}");
});
