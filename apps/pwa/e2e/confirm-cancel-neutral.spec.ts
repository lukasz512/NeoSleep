import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/**
 * CORE-377: the Cancel button on a confirm dialog is neutral, never red. Runs against the real API
 * and Postgres through the Resources "delete card" confirm — no harness page, no stubbed /api.
 */
test.skip(
  ({ browserName }) => browserName !== "chromium",
  "app logic only, not browser-engine-dependent",
);

function pdf(): Buffer {
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] >>",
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

async function login(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

const card = (page: Page, name: string) =>
  page.getByTestId("resource-document-tile").filter({ hasText: name });

test("@CORE-377 AC1 delete confirm on a Resources card has a grey Cancel and a red Delete; Cancel keeps the card after a reload", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const name = `Keep ${Date.now()}`;
  await login(page);
  await page.goto("/resources");
  await expect(page.getByTestId("resource-document-tile").first()).toBeVisible(
    { timeout: 30_000 },
  );
  await page.getByTestId("library-add").click();
  await page.getByTestId("library-add-input").setInputFiles({
    name: "keep.pdf",
    mimeType: "application/pdf",
    buffer: pdf(),
  });
  await page.getByTestId("library-add-title").locator("input").fill(name);
  const created = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/v1/library/items") &&
      r.request().method() === "POST",
  );
  await page.getByTestId("library-add-save").click();
  expect((await created).status()).toBe(201);

  await card(page, name).getByTestId("document-menu").click();
  await page.getByTestId("document-delete").click();
  const dialog = page.getByTestId("app-confirm-dialog");
  await expect(dialog).toBeVisible();

  const cancelBtn = dialog.getByRole("button", { name: "Cancel" });
  const deleteBtn = dialog.getByRole("button", { name: "Delete" });
  const cancelColor = await cancelBtn.evaluate(
    (el) => getComputedStyle(el).color,
  );
  const deleteColor = await deleteBtn.evaluate(
    (el) => getComputedStyle(el).color,
  );
  expect(cancelColor).not.toBe(deleteColor);
  await expect(cancelBtn).not.toHaveClass(/error/);
  await expect(deleteBtn).toHaveClass(/error/);

  await cancelBtn.click();
  await expect(dialog).toBeHidden();
  await page.reload();
  await expect(card(page, name)).toBeVisible({ timeout: 30_000 });

  // Clean up so reruns do not pile up cards.
  await card(page, name).getByTestId("document-menu").click();
  await page.getByTestId("document-delete").click();
  const deleted = page.waitForResponse(
    (r) =>
      r.request().method() === "DELETE" &&
      r.url().includes("/api/v1/library/items/"),
  );
  await page.getByRole("button", { name: "Delete" }).click();
  expect((await deleted).status()).toBe(204);
});
