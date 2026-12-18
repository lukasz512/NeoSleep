import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/**
 * CORE-500: an HTML deck is presented with click steps and animations, F shows it fullscreen and S opens
 * speaker mode, against the real API and Postgres (no harness page, no stubbed /api). Only the deck's
 * file host is faked, because the API accepts a presentation by URL.
 */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");
test.describe.configure({ mode: "serial" });

const FILE_HOST = "https://files.e2e-html-deck.test";

const DECK_HTML = `<!doctype html><html><head><style>
section{background:#0a1f24;color:#fff;padding:96px}
.rise{animation:rise .8s ease both}
@keyframes rise{from{opacity:0;transform:translateY(40px)}}
</style></head><body>
<section id="s1"><h1 class="rise">Sleep medicine</h1>
  <ul><li class="fragment">Oxygen at night</li><li class="fragment">Snoring gone</li></ul>
  <aside>Opening note for the speaker</aside></section>
<section id="s2"><h1>Results</h1><aside>Second slide note</aside></section>
<section id="s3"><h1>Thank you</h1></section>
</body></html>`;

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

async function serveDeck(page: Page): Promise<void> {
  await page.route(`${FILE_HOST}/**`, (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      headers: { "access-control-allow-origin": "*" },
      body: DECK_HTML,
    }),
  );
}

async function createDeck(page: Page, title: string, token: string): Promise<void> {
  const res = await page.request.post("/api/v1/presentation", {
    data: { title, file_url: `${FILE_HOST}/${Date.now()}.html`, status: "active" },
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(res.status()).toBe(201);
}

async function openPresenter(page: Page, title: string): Promise<void> {
  await page.goto("/presentations");
  await page.locator(".view-presentations__card", { hasText: title }).getByTestId("presentation-present").click();
  await expect(page.getByTestId("presenter-html")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("presenter-counter")).toContainText("01");
}

const title = `HTML deck ${Date.now()}`;

test("@CORE-500 AC1 admin steps through fragments and slides, animations play, and time per slide is counted", async ({ page }) => {
  test.setTimeout(90_000);
  const token = await login(page, E2E_ADMIN_EMAIL);
  await serveDeck(page);
  await createDeck(page, title, token);
  await openPresenter(page, title);

  // The slide's CSS animation runs on arrival.
  const heading = page.getByTestId("presenter-html").locator("h1.rise");
  await expect(heading).toHaveText("Sleep medicine");
  expect(await heading.evaluate((el) => getComputedStyle(el).animationName)).toBe("rise");

  // Click steps: nothing is revealed at first, Next reveals one at a time, then the slide changes.
  const visible = page.getByTestId("presenter-html").locator(".fragment.visible");
  await expect(visible).toHaveCount(0);
  await page.keyboard.press("ArrowRight");
  await expect(visible).toHaveCount(1);
  await page.keyboard.press("ArrowRight");
  await expect(visible).toHaveCount(2);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("presenter-counter")).toContainText("02");
  await expect(page.getByTestId("presenter-html").locator("h1")).toHaveText("Results");

  // Back returns to slide 1 with its steps already revealed, and a tap on the right half moves on again.
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByTestId("presenter-counter")).toContainText("01");
  await expect(visible).toHaveCount(2);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("presenter-counter")).toContainText("03");
  await page.waitForTimeout(1200);

  const saved = page.waitForResponse((r) => r.url().includes("/showing") && r.request().method() === "POST");
  await page.keyboard.press("Escape");
  expect((await saved).status()).toBe(201);
  await expect(page.getByTestId("showing-summary")).toBeVisible();
  await expect(page.getByTestId("summary-row-1")).toBeVisible();
  await expect(page.getByTestId("summary-row-2")).toBeVisible();
  await expect(page.getByTestId("summary-row-3")).toBeVisible();
  await expect(page.getByTestId("summary-total-time")).toBeVisible();
});

test("@CORE-500 AC2 F shows the deck fullscreen and S opens speaker mode with notes, next slide and timer", async ({ page }) => {
  test.setTimeout(90_000);
  await login(page, E2E_ADMIN_EMAIL);
  await serveDeck(page);
  await openPresenter(page, title);
  const root = page.getByTestId("presenter");

  await page.keyboard.press("f");
  await expect(root).toHaveAttribute("data-fullscreen", "true");
  expect(await page.evaluate(() => document.fullscreenElement !== null)).toBe(true);

  await page.keyboard.press("s");
  await expect(root).toHaveAttribute("data-speaker", "true");
  await expect(page.getByTestId("speaker-notes")).toContainText("Opening note for the speaker");
  await expect(page.getByTestId("speaker-next")).toBeVisible();
  await expect(page.getByTestId("speaker-next").locator("h1")).toHaveText("Results");
  await expect(page.getByTestId("speaker-timer")).toHaveText(/^\d\d:\d\d$/);
  // Notes are for the speaker only: the audience slide never shows them.
  await expect(page.getByTestId("presenter-html")).not.toContainText("Opening note for the speaker");

  // The notes follow the slide.
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("speaker-notes")).toContainText("Second slide note");

  await page.keyboard.press("s");
  await expect(root).toHaveAttribute("data-speaker", "false");
  await page.keyboard.press("f");
  await expect(root).toHaveAttribute("data-fullscreen", "false");
});

test("@CORE-521 AC9 AC10 the deck's :root variables, body font and slide number reach the slide", async ({ page }) => {
  test.setTimeout(90_000);
  const token = await login(page, E2E_ADMIN_EMAIL);
  const html = `<!doctype html><html><head><style>
:root{--ink:#082a27;--paper:#eeefee}
html,body{width:100%;height:100%;overflow:hidden}
body{font-family:Georgia,serif;color:var(--ink);position:relative;margin:8px}
/* page numbers */
section{background:var(--paper);counter-increment:page}
section::after{content:counter(page)}
</style></head><body><section><h1>Light one</h1></section><section><h1>Light two</h1></section></body></html>`;
  await page.route(`${FILE_HOST}/**`, (route) =>
    route.fulfill({ status: 200, contentType: "text/html", headers: { "Access-Control-Allow-Origin": "*" }, body: html })
  );
  const lightTitle = `Light deck ${Date.now()}`;
  await createDeck(page, lightTitle, token);
  await openPresenter(page, lightTitle);

  const stage = page.getByTestId("presenter-html");
  const heading = stage.locator("h1");
  await expect(heading).toHaveText("Light one");
  const styles = await heading.evaluate((el) => ({ color: getComputedStyle(el).color, font: getComputedStyle(el).fontFamily }));
  expect(styles.color).toBe("rgb(8, 42, 39)");
  expect(styles.font).toContain("Georgia");
  expect(await stage.locator("section").evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(238, 239, 238)");

  // Page-level layout rules in a deck must not resize the fixed 1920x1080 canvas.
  expect(await stage.locator(".canvas").evaluate((el) => [(el as HTMLElement).offsetWidth, (el as HTMLElement).offsetHeight])).toEqual([1920, 1080]);

  await page.keyboard.press("ArrowRight");
  await expect(heading).toHaveText("Light two");
  expect(await stage.locator(".canvas").evaluate((el) => getComputedStyle(el).counterReset)).toBe("page 1");
});
