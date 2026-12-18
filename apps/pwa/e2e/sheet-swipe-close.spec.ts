import { test, expect, devices, type Page } from "@playwright/test";
import { APP_STORAGE_KEYS } from "../src/config/storageKeys";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

/**
 * CORE-593: swipe down closes phone bottom sheets (vSheetDrag), against the real API at phone width.
 * Real touches through CDP, so the browser decides between scrolling and our gesture — chromium only.
 */
test.skip(({ browserName }) => browserName !== "chromium", "touch input goes through CDP");
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, userAgent: devices["Pixel 7"].userAgent });

async function login(page: Page): Promise<void> {
  const response = await page.request.post("/api/v1/auth/login", { data: { email: E2E_ADMIN_EMAIL, password: e2ePassword() } });
  expect(response.ok(), await response.text()).toBeTruthy();
  const session = (await response.json()) as { refresh_token: string };
  await page.addInitScript(
    ([key, value]) => {
      if (sessionStorage.getItem("e2e-signed-in")) return;
      sessionStorage.setItem("e2e-signed-in", "1");
      localStorage.setItem(key, value);
    },
    [APP_STORAGE_KEYS.refreshToken, session.refresh_token],
  );
}

/** One finger from the middle of `testId`, `distance` px down (negative: up), slow enough not to count as a flick. */
async function swipe(page: Page, testId: string, distance: number): Promise<void> {
  const box = await page.getByTestId(testId).boundingBox();
  if (!box) throw new Error(`${testId} is not on screen`);
  const x = box.x + Math.min(box.width / 2, 120);
  const y = box.y + Math.min(box.height / 2, 200);
  const cdp = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", at?: number) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: at === undefined ? [] : [{ x, y: at }] });
  await send("touchStart", y);
  for (let step = 1; step <= 10; step++) {
    await page.waitForTimeout(30);
    await send("touchMove", y + (distance * step) / 10);
  }
  await send("touchEnd");
  await cdp.detach();
}

/** The "new appointment" sheet of the seeded patient: a header, a scrolling body and typed input. */
async function openSheet(page: Page): Promise<void> {
  await login(page);
  await page.goto(`/patients/${process.env.E2E_PATIENT_ID}`);
  // The summary tile on a phone, the header button on a desktop.
  await page.getByRole("button", { name: /Next appointment|Book appointment/ }).filter({ visible: true }).first().click();
  await expect(page.getByTestId("appointment-submit")).toBeVisible();
  // Let the slide-up finish, so the finger lands where the box was measured.
  await page.waitForTimeout(600);
}

const sheet = (page: Page) => page.getByTestId("app-form-dialog");

test("@CORE-593 AC1 a short drag snaps back, a long one from the header closes the sheet", async ({ page }) => {
  await openSheet(page);
  await swipe(page, "app-dialog-header-title", 30);
  await page.waitForTimeout(400);
  await expect(sheet(page)).toBeVisible();
  await swipe(page, "app-dialog-header-title", 300);
  await expect(sheet(page)).toBeHidden();
});

test("@CORE-593 AC2 dragging the content does not close the sheet", async ({ page }) => {
  await openSheet(page);
  await swipe(page, "app-form-dialog-body", -200);
  await swipe(page, "app-form-dialog-body", 300);
  await page.waitForTimeout(400);
  await expect(sheet(page)).toBeVisible();
});

test("@CORE-593 AC3 after typing, the drag asks first and Cancel keeps the text", async ({ page }) => {
  await openSheet(page);
  const notes = sheet(page).locator("textarea:not([readonly])").first();
  await notes.fill("Bring the old splint");
  await notes.blur();
  await swipe(page, "app-dialog-header-title", 300);
  const confirm = page.getByTestId("app-confirm-dialog");
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(confirm).toBeHidden();
  await expect(notes).toHaveValue("Bring the old splint");
});

test("@CORE-593 AC4 a desktop dialog ignores the drag", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openSheet(page);
  await swipe(page, "app-dialog-header-title", 300);
  await page.waitForTimeout(400);
  await expect(sheet(page)).toBeVisible();
});
