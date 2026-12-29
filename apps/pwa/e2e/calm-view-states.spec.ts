import { test, expect, type Page, type Route } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/**
 * CORE-566: calm view states on a real list. Real API and Postgres; the list request is only held
 * back (then sent on to the server) to make the loading states observable.
 */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");

const LIST_API = /\/api\/v1\/patient(\?|$)/;
const DOCUMENTS_API = /\/api\/v1\/document-content/;
const ROWS = ".app-entity-list__table tbody tr .v-data-table__td";
/** First visit of a list: the dev server compiles the route and the suite runs in parallel, so the first rows can take longer than the 5 s default. */
const FIRST_LOAD_MS = 20_000;
const SKELETON = ".app-entity-list__skeleton:not(.app-entity-list__skeleton--pending)";
const NO_RESULTS = ".app-entity-list__no-results-placeholder";

async function signIn(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

async function holdList(page: Page, ms: number): Promise<void> {
  await page.route(LIST_API, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, ms));
    await route.continue();
  });
}

/** Records when the visible skeleton appeared and left, in the page's own clock. */
async function watchSkeleton(page: Page): Promise<void> {
  await page.addInitScript((selector) => {
    const seen: { from: number | null; to: number | null } = { from: null, to: null };
    (window as unknown as { __skeleton: typeof seen }).__skeleton = seen;
    new MutationObserver(() => {
      const shown = document.querySelector(selector) !== null;
      if (shown && seen.from === null) seen.from = performance.now();
      if (!shown && seen.from !== null && seen.to === null) seen.to = performance.now();
    }).observe(document, { subtree: true, childList: true, attributes: true });
  }, SKELETON);
}

const skeletonTimes = (page: Page) =>
  page.evaluate(() => (window as unknown as { __skeleton: { from: number | null; to: number | null } }).__skeleton);

const search = (page: Page) => page.getByTestId("entity-list-search").locator("input");

test("@CORE-566 AC1 AC7 searching to nothing fades to the one no-results state and clearing brings the rows back", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/patients");
  await expect(page.locator(ROWS).first()).toBeVisible({ timeout: FIRST_LOAD_MS });

  await search(page).fill("zzz-nobody-566");
  const empty = page.locator(NO_RESULTS);
  await expect(empty).toBeVisible();
  await expect(empty).toHaveClass(/app-state-view/);
  await expect(page.locator(ROWS)).toHaveCount(0);

  await empty.locator(".app-entity-list__no-results-clear").click();
  await expect(page.locator(ROWS).first()).toBeVisible();
  await expect(empty).toHaveCount(0);
});

test("@CORE-566 AC2 a fast answer never shows a skeleton", async ({ page }) => {
  await watchSkeleton(page);
  await signIn(page);
  // The dev server can take longer than 200 ms to answer, so take the real answer once and replay it at once.
  let answer: Awaited<ReturnType<Route["fetch"]>> | undefined;
  let body: Buffer | undefined;
  await page.route(LIST_API, async (route) => {
    if (!answer) {
      answer = await route.fetch();
      body = await answer.body();
    }
    await route.fulfill({ response: answer, body });
  });
  // First visit warms the dev server's modules (a cold start can take seconds); only the reload is judged.
  await page.goto("/patients");
  await expect(page.locator(ROWS).first()).toBeVisible({ timeout: 30_000 });
  await page.reload();
  await expect(page.locator(ROWS).first()).toBeVisible({ timeout: 30_000 });
  expect((await skeletonTimes(page)).from).toBeNull();
});

test("@CORE-566 AC3 AC4 a slow list shows the skeleton late, keeps it long enough and the toolbar never moves", async ({
  page,
}) => {
  await watchSkeleton(page);
  await signIn(page);
  await holdList(page, 350);
  await page.goto("/patients");

  const toolbar = page.getByTestId("entity-list-toolbar");
  await expect(toolbar).toBeVisible();
  await expect(page.locator(ROWS)).toHaveCount(0);
  // Measure once the page entrance (a 10 px lift) is over. Two equal samples are not enough: under CI load the
  // compositor can hold the first frame, so the box looks settled before the lift has even started.
  await expect(page.locator('[class*="view-fade-lift-enter"]')).toHaveCount(0);
  let last = "";
  await expect
    .poll(async () => {
      const now = JSON.stringify(await toolbar.boundingBox());
      const settled = now === last;
      last = now;
      return settled;
    })
    .toBe(true);
  const before = await toolbar.boundingBox();

  await expect(page.locator(SKELETON)).toBeVisible();
  await expect(page.locator(ROWS).first()).toBeVisible();
  const after = await toolbar.boundingBox();
  expect(after?.y).toBe(before?.y);
  expect(after?.x).toBe(before?.x);

  // The answer lands ~150 ms after the skeleton appears; it must still stay its full 400 ms.
  await expect.poll(async () => (await skeletonTimes(page)).to).not.toBeNull();
  const { from, to } = await skeletonTimes(page);
  expect((to as number) - (from as number)).toBeGreaterThanOrEqual(390);
});

test("@CORE-566 AC5 returning to a visited list shows its rows at once", async ({ page }) => {
  await signIn(page);
  await page.goto("/patients");
  await expect(page.locator(ROWS).first()).toBeVisible({ timeout: FIRST_LOAD_MS });

  await page.locator('a[href="/calendar"]').first().click();
  await page.waitForURL("**/calendar");
  await holdList(page, 3000);
  await page.locator('a[href="/patients"]').first().click();
  await page.waitForURL("**/patients");

  await expect(page.locator(ROWS).first()).toBeVisible({ timeout: 1500 });
  await expect(page.locator(SKELETON)).toHaveCount(0);
});

test("@CORE-566 AC8 reduced motion fades the states without moving them", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signIn(page);
  await page.goto("/patients");
  await search(page).fill("zzz-nobody-566");
  const wrap = page.locator(NO_RESULTS);
  await expect(wrap).toBeVisible();
  const moves = await page.evaluate(() =>
    document.getAnimations().some((a) =>
      (a.effect as KeyframeEffect).getKeyframes().some((frame) => "transform" in frame),
    ),
  );
  expect(moves).toBe(false);
});

test("@CORE-566 AC6 a loading page shows the skeleton, not a spinner", async ({ page }) => {
  await signIn(page);
  await page.route(DOCUMENTS_API, async (route) => {
    await new Promise((r) => setTimeout(r, 3000));
    await route.continue();
  });
  await page.goto("/documents");
  await expect(page.locator(".app-loading-state.app-skeleton-lines--shown")).toBeVisible();
  await expect(page.locator(".app-spinner")).toHaveCount(0);
});
