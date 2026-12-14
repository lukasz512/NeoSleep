import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, E2E_EMAIL, e2ePassword } from "./credentials";

/**
 * CORE-440: present a PDF, rate pages silently by dragging, finish and read the summary, against the
 * real API and Postgres (no harness page, no stubbed /api). Only the PDF's file host is faked, because
 * the API accepts a presentation by URL and a fixture host keeps the test self-contained.
 */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");
test.describe.configure({ mode: "serial" });

const FILE_HOST = "https://files.e2e-presenter.test";

/** A tiny valid PDF with `pages` blank pages (pdfjs rebuilds the xref table itself). */
function pdfWithPages(pages: number): Buffer {
  const kids = Array.from({ length: pages }, (_, i) => `${3 + i} 0 R`).join(" ");
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${kids}] /Count ${pages} >>`,
    ...Array.from({ length: pages }, () => "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] >>"),
  ];
  let body = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(body.length);
    body += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = body.length;
  body += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) body += `${String(off).padStart(10, "0")} 00000 n \n`;
  body += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, "latin1");
}

/** Logs in through the form and returns the access token (memory-only in the app, so read it off the response). */
async function login(page: Page, email: string): Promise<string> {
  const loginResponse = page.waitForResponse((r) => r.url().endsWith("/api/v1/auth/login") && r.request().method() === "POST");
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  const { token } = (await (await loginResponse).json()) as { token: string };
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  return token;
}

async function serveDeck(page: Page, pages: number): Promise<void> {
  await page.route(`${FILE_HOST}/**`, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/pdf",
      headers: { "access-control-allow-origin": "*" },
      body: pdfWithPages(pages),
    }),
  );
}

async function createDeck(page: Page, title: string, token: string): Promise<void> {
  const res = await page.request.post("/api/v1/presentation", {
    data: { title, file_url: `${FILE_HOST}/${Date.now()}.pdf`, status: "active" },
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(res.status()).toBe(201);
}

function card(page: Page, title: string) {
  return page.locator(".view-presentations__card", { hasText: title });
}

/** Drags on the stage from `fromFrac` to `toFrac` of its height, the way a rep's finger would. */
async function drag(page: Page, fromFrac: number, toFrac: number): Promise<void> {
  // The presenter slides in; wait until the stage stopped moving before measuring it.
  const stage = page.getByTestId("presenter-stage");
  let box = await stage.boundingBox();
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(100);
    const next = await stage.boundingBox();
    const settled = box && next && Math.abs(box.y - next.y) < 0.5 && Math.abs(box.height - next.height) < 0.5;
    box = next;
    if (settled) break;
  }
  if (!box) throw new Error("presenter stage has no box");
  const x = box.x + box.width / 2;
  await page.mouse.move(x, box.y + box.height * fromFrac);
  await page.mouse.down();
  await page.mouse.move(x, box.y + box.height * ((fromFrac + toFrac) / 2), { steps: 6 });
  await page.mouse.move(x, box.y + box.height * toFrac, { steps: 6 });
  await page.mouse.up();
}

const title = `Deck ${Date.now()}`;

test("@CORE-440 AC1 @CORE-440 AC2 @CORE-440 AC3 @CORE-494 AC2 admin presents, rates by dragging, closes and the summary survives a reload", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const token = await login(page, E2E_ADMIN_EMAIL);
  await serveDeck(page, 3);
  await createDeck(page, title, token);
  await page.goto("/presentations");
  await card(page, title).getByTestId("presentation-present").click();
  await expect(page.getByTestId("presenter-counter")).toContainText("01", { timeout: 30_000 });
  // The counter shows while the PDF is still loading and keys are ignored until it is ready (CORE-494).
  await expect(page.locator(".presenter__status")).toHaveCount(0, { timeout: 30_000 });

  // Page 1: release at the very top = 10. Nothing is drawn for the doctor to see.
  await drag(page, 0.7, 0.01);
  await expect(page.getByTestId("presenter-stage").getByRole("slider")).toHaveCount(0);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("presenter-counter")).toContainText("02");
  // Page 2: release at the very bottom = 0.
  await drag(page, 0.1, 0.99);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("presenter-counter")).toContainText("03");
  // Page 3 is looked at for a moment but not rated.
  await page.waitForTimeout(1200);

  const saved = page.waitForResponse(
    (r) => r.url().includes("/showing") && r.request().method() === "POST",
  );
  await page.keyboard.press("Escape");
  expect((await saved).status()).toBe(201);

  await expect(page.getByTestId("showing-summary")).toBeVisible();
  await expect(page.getByTestId("summary-row-1")).toContainText("10/10");
  await expect(page.getByTestId("summary-row-2")).toContainText("0/10");
  await expect(page.getByTestId("summary-row-3")).toContainText("Not rated");
  await expect(page.getByTestId("summary-average")).toContainText("5 / 10");

  await page.reload();
  await card(page, title).getByTestId("presentation-showings").click();
  await expect(page.getByTestId("summary-row-1")).toContainText("10/10");
  await expect(page.getByTestId("summary-average")).toContainText("5 / 10");
  await expect(page.getByTestId("summary-total-time")).toBeVisible();
});

test("@CORE-440 AC4 the footer dot opens quick config, skipping a page changes what the presenter shows", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await login(page, E2E_ADMIN_EMAIL);
  await serveDeck(page, 3);
  await page.goto("/presentations");
  await card(page, title).getByTestId("presentation-present").click();
  await expect(page.getByTestId("presenter-counter")).toContainText("01", { timeout: 30_000 });
  // The counter shows while the PDF is still loading and keys are ignored until it is ready (CORE-494).
  await expect(page.locator(".presenter__status")).toHaveCount(0, { timeout: 30_000 });

  await page.getByTestId("presenter-dot").click();
  await expect(page.getByTestId("presenter-config")).toBeVisible();
  await page.getByTestId("presenter-page-toggle-2").locator("input").click({ force: true });
  // The panel is part of the presenter, so close it with the dot and move on: page 2 is skipped.
  await page.getByTestId("presenter-dot").click();
  await expect(page.getByTestId("presenter-config")).toHaveCount(0);
  // The counter counts the pages that are shown, so the second shown page is original page 3.
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("presenter-counter")).toContainText("02");
  await page.waitForTimeout(600);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("showing-summary")).toBeVisible();
  await expect(page.getByTestId("summary-row-3")).toBeVisible();
  await expect(page.getByTestId("summary-row-2")).toHaveCount(0);
});

test("@CORE-440 AC5 a rep does not see the present entry and the API refuses", async ({ page }) => {
  test.setTimeout(60_000);
  const token = await login(page, E2E_EMAIL);
  const headers = { Authorization: `Bearer ${token}` };
  await page.goto("/presentations");
  await expect(page.locator(".view-presentations__card").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("presentation-present")).toHaveCount(0);
  await expect(page.getByTestId("presentation-showings")).toHaveCount(0);
  const list = await page.request.get("/api/v1/presentation", { headers });
  const first = ((await list.json()) as { items?: { id: string }[] }).items?.[0];
  if (first) {
    const res = await page.request.get(`/api/v1/presentation/${first.id}/showing`, { headers });
    expect(res.status()).toBe(403);
  }
});
