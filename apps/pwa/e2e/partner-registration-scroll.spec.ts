import { test, expect, type Page } from "@playwright/test";

/**
 * Real-browser guard for "the partner registration form doesn't scroll outside
 * Chrome" (reported again 2026-09-25). The page is taller than the viewport and
 * scrolls inside .partner-registration (PublicLayout itself is a fixed 100dvh,
 * overflow hidden), so scrolling is pure layout + event routing — invisible to
 * jsdom, hence Playwright on all three engines.
 *
 * The invite API is stubbed with page.route (no DB, no token): only what the
 * page renders matters here, not the invite logic (covered by apps/api's
 * integration tests).
 */

const PREVIEW = {
  email: "doctor@example.com",
  phone: "+52 55 9876 5432",
  firstName: "Ana",
  lastName: "García",
  clinicName: "Clínica Sonrisa",
  clinicEmail: "clinica@example.com",
  clinicPhone: "+52 55 1234 5678",
  clinicAddress: "Av. Reforma 123, CDMX",
  taxId: null,
  jurisdiction: "MX",
  licenseNumber: "1234567",
  practiceRole: "staff",
  documents: { agreementVersionId: "agr-1", dpaVersionId: "dpa-1", noticeVersionId: "not-1" },
};

// A cold page load plus the wheel gestures don't fit the 30s default on a slow
// WebKit runner. The flake hunts of 2026-11-26 (ubuntu-latest) measured 12-15s
// until the form rendered and ~5s per gesture or dialog step; every gesture
// scrolled correctly and the tests died of the budget, first the desktop one,
// then the dialog one. Same budget as the sibling partner-document-dialog spec;
// the assertions are unchanged.
test.describe.configure({ timeout: 90_000 });

async function openRegistration(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.route(
    (url) => /^\/(api|auth)\//.test(url.pathname),
    (route) =>
      route.request().url().includes("/invite/validate")
        ? route.fulfill({ json: PREVIEW })
        : route.fulfill({ status: 401, json: {} }),
  );
  await page.goto("/partner-register?token=e2e");
  // A cold WebKit page on a busy CI runner can take longer than the 5s default
  // to render this first view (flaked on PR #233, even after the global warm-up).
  await expect(page.locator(".partner-registration__documents")).toBeVisible({ timeout: 20_000 });
  // The card zooms in after the backdrop intro — measure once it has settled.
  await animationsSettled(page);
}

// The backdrop's gradient/orb loops are infinite and never settle; skip them.
const animationsSettled = (page: Page) =>
  page.waitForFunction(() =>
    document
      .getAnimations()
      .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
      .every((a) => a.playState !== "running"),
  );

const scrollTop = (page: Page) =>
  page.evaluate(() => document.querySelector(".partner-registration")!.scrollTop);

async function wheelAt(page: Page, x: number, y: number) {
  await page.evaluate(() => {
    document.querySelector(".partner-registration")!.scrollTop = 0;
  });
  await page.mouse.move(x, y);
  // WebKit latches a wheel gesture to where it started for a short while —
  // let the previous one end so this one is hit-tested at (x, y).
  await page.waitForTimeout(500);
  await page.mouse.wheel(0, 800);
  await expect.poll(() => scrollTop(page)).toBeGreaterThan(100);
}

for (const [label, width, height] of [
  ["desktop", 1280, 720],
  ["narrow window", 760, 640],
] as const) {
  test(`${label}: the form scrolls with the wheel over the card and over the background`, async ({ page }) => {
    await openRegistration(page, width, height);
    // Polled, not measured once: on a loaded CI runner WebKit can report the
    // documents block as visible one layout pass before the form below it has
    // its full height (scrollHeight === clientHeight for a moment, flake hunt
    // 2026-11-25). A page that really doesn't overflow still fails here.
    await expect
      .poll(() =>
        page.evaluate(() => {
          const el = document.querySelector(".partner-registration")!;
          return el.scrollHeight - el.clientHeight;
        }),
      )
      .toBeGreaterThan(0);

    await wheelAt(page, width / 2, height / 2); // over the card
    await wheelAt(page, 8, height / 2); // over the background, left edge
    await wheelAt(page, width - 8, height - 40); // over the background, bottom right

    // The Finish button is reachable.
    await page.locator(".partner-registration__submit").scrollIntoViewIfNeeded();
    await expect(page.locator(".partner-registration__submit")).toBeInViewport();
  });
}

test("the form still scrolls after the Edit details dialog was opened and closed", async ({ page }) => {
  await openRegistration(page, 1280, 720);
  // NEO-270: person and clinic cards each have an edit button, so target the clinic one.
  await page.getByTestId("edit-clinic").click();
  await expect(page.locator(".v-dialog .v-card")).toBeVisible();
  // Press Escape on a dialog that has finished opening, as a person would.
  // Vuetify marks an overlay as the top one in a timer after it opens and
  // ignores Escape until then; on a slow WebKit runner the key arrived ~0.1s
  // after the card showed, before that timer, and the dialog stayed open
  // (flake hunt 2026-11-26, reproduced locally by sending Escape in the same
  // task as the click; a later Escape closes it).
  await animationsSettled(page);
  // Still flaky on ubuntu-latest WebKit after the wait above (flake hunt
  // 2026-12-06, CORE-351): Vuetify's top-overlay timer can outlast the
  // animations, so the first Escape is dropped. Like a person, press Escape
  // again until the dialog closes; the dialog must still end up closed.
  await expect(async () => {
    if (await page.locator(".v-dialog .v-card").isVisible()) await page.keyboard.press("Escape");
    await expect(page.locator(".v-dialog .v-card")).toBeHidden({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await wheelAt(page, 640, 400);
});
