import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, E2E_EMAIL, e2ePassword } from "./credentials";

/**
 * NEO-261: replacing a Resources PDF against the real API and Postgres — no harness page, no
 * stubbed /api. The cover is rendered by pdfjs in the browser, the bytes go to the library storage
 * and come back through the signed file route. App logic, not engine-dependent: chromium only.
 */
test.skip(
  ({ browserName }) => browserName !== "chromium",
  "app logic only, not browser-engine-dependent",
);
test.describe.configure({ mode: "serial" });

/** A tiny valid PDF with `pages` blank pages (pdfjs rebuilds the xref table itself). */
function pdfWithPages(pages: number): Buffer {
  const kids = Array.from({ length: pages }, (_, i) => `${3 + i} 0 R`).join(
    " ",
  );
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${kids}] /Count ${pages} >>`,
    ...Array.from(
      { length: pages },
      () => "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] >>",
    ),
  ];
  let body = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(body.length);
    body += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = body.length;
  body += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets)
    body += `${String(off).padStart(10, "0")} 00000 n \n`;
  body += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, "latin1");
}

async function login(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

async function openResources(page: Page) {
  await page.goto("/resources");
  const tile = page.getByTestId("resource-document-tile").first();
  await expect(tile).toBeVisible({ timeout: 30_000 });
  return tile;
}

test("@NEO-261 AC1 admin replaces a PDF on its card → new slide count shows at once and after a reload", async ({
  page,
}) => {
  await login(page, E2E_ADMIN_EMAIL);
  const tile = await openResources(page);
  await expect(tile.getByTestId("document-replace-button")).toHaveCount(0);
  await expect(tile.getByTestId("document-history-button")).toHaveCount(0);
  await tile.getByTestId("document-menu").click();
  await expect(page.getByTestId("document-replace")).toBeVisible();
  await page.keyboard.press("Escape");

  const uploaded = page.waitForResponse(
    (r) =>
      r.url().includes("/api/v1/library/items/") &&
      r.request().method() === "POST",
  );
  await tile.getByTestId("document-replace-input").setInputFiles({
    name: "new.pdf",
    mimeType: "application/pdf",
    buffer: pdfWithPages(3),
  });
  expect((await uploaded).status()).toBe(201);

  await expect(tile.getByTestId("document-slides")).toContainText("3");
  await page.reload();
  await expect(
    page
      .getByTestId("resource-document-tile")
      .first()
      .getByTestId("document-slides"),
  ).toContainText("3");
});

test("@NEO-261 AC2 an undo toast follows a replace and Undo brings the previous file back", async ({
  page,
}) => {
  await login(page, E2E_ADMIN_EMAIL);
  const tile = await openResources(page);
  const uploaded = page.waitForResponse(
    (r) =>
      r.url().includes("/api/v1/library/items/") &&
      r.request().method() === "POST",
  );
  await tile.getByTestId("document-replace-input").setInputFiles({
    name: "five.pdf",
    mimeType: "application/pdf",
    buffer: pdfWithPages(5),
  });
  expect((await uploaded).status()).toBe(201);
  await expect(tile.getByTestId("document-slides")).toContainText("5");

  const restored = page.waitForResponse(
    (r) => r.url().endsWith("/restore") && r.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Undo" }).click();
  expect((await restored).ok()).toBe(true);
  await expect(tile.getByTestId("document-slides")).not.toContainText("5");
  await page.reload();
  await expect(
    page
      .getByTestId("resource-document-tile")
      .first()
      .getByTestId("document-slides"),
  ).toContainText("3");
});

test("@NEO-261 AC3 admin opens the version history and restores an older version that stays current after a reload", async ({
  page,
}) => {
  await login(page, E2E_ADMIN_EMAIL);
  const tile = await openResources(page);
  await tile.getByTestId("document-menu").click();
  await page.getByTestId("document-history").click();

  const dialog = page.getByTestId("library-history-dialog");
  await expect(dialog.getByTestId("library-history-row").first()).toBeVisible();
  expect(
    await dialog.getByTestId("library-history-row").count(),
  ).toBeGreaterThanOrEqual(3);

  const restored = page.waitForResponse(
    (r) => r.url().endsWith("/restore") && r.request().method() === "POST",
  );
  await dialog.getByTestId("library-history-restore").last().click();
  expect((await restored).ok()).toBe(true);
  await expect(dialog.locator('[data-current="true"]')).toHaveCount(1);
});

test("@NEO-261 AC4 a rep sees no replace or history controls on the cards (the API refusal is proven in library.spec.ts)", async ({
  page,
}) => {
  await login(page, E2E_EMAIL);
  const tile = await openResources(page);
  await tile.getByTestId("document-menu").click();
  await expect(page.getByTestId("document-replace")).toHaveCount(0);
  await expect(page.getByTestId("document-history")).toHaveCount(0);
  await expect(tile.getByTestId("document-replace-input")).toHaveCount(0);
  await expect(tile.getByTestId("document-replace-button")).toHaveCount(0);
  await expect(tile.getByTestId("document-history-button")).toHaveCount(0);
});

test("@NEO-261 AC8 admin adds a new file with the plus in the header → a card appears, also after a reload and for a rep", async ({
  page,
  browser,
}) => {
  // Two sessions (admin, then a fresh rep context), an upload and a reload: slower than the 30 s default on CI.
  test.setTimeout(90_000);
  const name = `E2E file ${Date.now()}`;
  await login(page, E2E_ADMIN_EMAIL);
  await openResources(page);
  await page.getByTestId("library-add").click();
  await page.getByTestId("library-add-input").setInputFiles({
    name: "added.pdf",
    mimeType: "application/pdf",
    buffer: pdfWithPages(4),
  });
  await page.getByTestId("library-add-title").locator("input").fill(name);
  const created = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/v1/library/items") &&
      r.request().method() === "POST",
  );
  await page.getByTestId("library-add-save").click();
  expect((await created).status()).toBe(201);
  await expect(page.getByText(name)).toBeVisible();
  await page.reload();
  await expect(page.getByText(name)).toBeVisible();
  await page.screenshot({ path: "test-results/neo-261-after-add.png" });

  const repContext = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
  });
  const repPage = await repContext.newPage();
  await login(repPage, E2E_EMAIL);
  await openResources(repPage);
  await expect(repPage.getByText(name)).toBeVisible();
  await repContext.close();
});

/** Adds a card with a unique name so rename/delete never depend on what other runs left behind. */
async function addOwnCard(page: Page, name: string): Promise<void> {
  await openResources(page);
  await page.getByTestId("library-add").click();
  await page.getByTestId("library-add-input").setInputFiles({
    name: "own.pdf",
    mimeType: "application/pdf",
    buffer: pdfWithPages(2),
  });
  await page.getByTestId("library-add-title").locator("input").fill(name);
  const created = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/v1/library/items") &&
      r.request().method() === "POST",
  );
  await page.getByTestId("library-add-save").click();
  expect((await created).status()).toBe(201);
  await expect(cardNamed(page, name)).toBeVisible();
}

function cardNamed(page: Page, name: string) {
  return page.getByTestId("resource-document-tile").filter({ hasText: name });
}

test("@NEO-261 AC10 admin renames a card from its menu → the new name shows after a reload", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const stamp = Date.now();
  const original = `Own ${stamp}`;
  const name = `Renamed ${stamp}`;
  await login(page, E2E_ADMIN_EMAIL);
  await addOwnCard(page, original);
  await cardNamed(page, original).getByTestId("document-menu").click();
  await page.getByTestId("document-rename").click();
  await page.getByTestId("document-rename-input").locator("input").fill(name);
  await page.getByTestId("document-rename-save").click();
  await expect(cardNamed(page, name)).toBeVisible();
  await page.reload();
  await expect(cardNamed(page, name)).toBeVisible();
  await expect(cardNamed(page, original)).toHaveCount(0);
});

test("@NEO-261 AC11 admin deletes a card after a confirm → it is gone after a reload", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const name = `Doomed ${Date.now()}`;
  await login(page, E2E_ADMIN_EMAIL);
  await addOwnCard(page, name);
  await cardNamed(page, name).getByTestId("document-menu").click();
  await page.getByTestId("document-delete").click();
  const deleted = page.waitForResponse(
    (r) =>
      r.request().method() === "DELETE" &&
      r.url().includes("/api/v1/library/items/"),
  );
  await page.getByRole("button", { name: "Delete" }).click();
  expect((await deleted).status()).toBe(204);
  await page.reload();
  await expect(
    page.getByTestId("resource-document-tile").first(),
  ).toBeVisible();
  await expect(cardNamed(page, name)).toHaveCount(0);
});

test("@NEO-261 AC12 a rep sees no plus button and no rename or delete items", async ({
  page,
}) => {
  await login(page, E2E_EMAIL);
  const tile = await openResources(page);
  await expect(page.getByTestId("library-add")).toHaveCount(0);
  await tile.getByTestId("document-menu").click();
  await expect(page.getByTestId("document-rename")).toHaveCount(0);
  await expect(page.getByTestId("document-delete")).toHaveCount(0);
});

test("@NEO-261 AC14 the X on the add-file dialog closes it, asking to discard when a file is picked", async ({
  page,
}) => {
  await login(page, E2E_ADMIN_EMAIL);
  await openResources(page);
  await page.getByTestId("library-add").click();
  const dialog = page.getByTestId("app-form-dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);

  await page.getByTestId("library-add").click();
  await page.getByTestId("library-add-input").setInputFiles({
    name: "x.pdf",
    mimeType: "application/pdf",
    buffer: pdfWithPages(1),
  });
  await page
    .getByTestId("app-form-dialog")
    .getByRole("button", { name: "Close" })
    .click();
  await page.getByRole("button", { name: "Discard" }).click();
  await expect(page.getByTestId("app-form-dialog")).toHaveCount(0);
});

test("@NEO-261 AC15 an overlay click does not close the add-file dialog once a file or name is filled in", async ({
  page,
}) => {
  await login(page, E2E_ADMIN_EMAIL);
  await openResources(page);
  await page.getByTestId("library-add").click();
  await page.getByTestId("library-add-title").locator("input").fill("Keep me");
  await page.mouse.click(5, 5);
  await expect(page.getByTestId("app-form-dialog")).toBeVisible();
  await expect(
    page.getByTestId("library-add-title").locator("input"),
  ).toHaveValue("Keep me");
});

test("@NEO-261 AC16 every item in the card menu has an icon and Delete is red", async ({
  page,
}) => {
  await login(page, E2E_ADMIN_EMAIL);
  const tile = await openResources(page);
  await tile.getByTestId("document-menu").click();
  for (const id of [
    "document-replace",
    "document-history",
    "document-rename",
    "document-delete",
  ]) {
    await expect(
      page
        .getByTestId(id)
        .locator(".v-list-item__prepend svg, .v-list-item__prepend .v-icon"),
    ).toHaveCount(1);
  }
  const color = await page
    .getByTestId("document-delete")
    .evaluate((el) => getComputedStyle(el).color);
  const [r, g, b] = (color.match(/\d+/g) ?? []).map(Number);
  expect(r).toBeGreaterThan(g + 60);
  expect(r).toBeGreaterThan(b + 60);
});

test("@NEO-261 AC17 the add plus is the primary colour like the plus on Patients, not black", async ({
  page,
}) => {
  await login(page, E2E_ADMIN_EMAIL);
  await page.goto("/patients");
  const colorOf = (id: string) =>
    page
      .getByTestId(id)
      .first()
      .evaluate((el) => getComputedStyle(el).color);
  const patientsColor = await page
    .locator(".app-entity-list__add")
    .first()
    .evaluate((el) => getComputedStyle(el).color);
  await openResources(page);
  const resourcesColor = await colorOf("library-add");
  expect(resourcesColor).toBe(patientsColor);
  expect(resourcesColor).not.toBe("rgb(0, 0, 0)");
});
