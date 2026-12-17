import { test, expect, type Page } from "@playwright/test";
import { E2E_EMAIL, e2ePassword } from "./credentials";

/** CORE-548: the halo toast on the real app and API; the browser goes offline so that signing in fails. */
test.skip(({ browserName }) => browserName !== "chromium", "styling and timers, not engine-dependent");

async function failedSignInToast(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.context().setOffline(true);
  await page.getByRole("button", { name: "Sign in" }).click();
  const toast = page.locator(".notif-toast").first();
  await expect(toast).toBeVisible();
  return toast;
}

const animation = (el: Element, selector: string) => getComputedStyle(el.querySelector(selector)!).animationName;

test("@CORE-548 AC1 a toast counts down on its ring, without a bottom bar", async ({ page }) => {
  const toast = await failedSignInToast(page);
  expect(await toast.evaluate(animation, ".notif-toast__ring-progress")).toContain("notif-ring");
  await expect(toast.locator(".notif-toast__bar")).toHaveCount(0);
});

test("@CORE-548 AC1 the close button answers a tap just outside its drawn edge", async ({ page }) => {
  const toast = await failedSignInToast(page);
  await toast.hover(); // holds the toast and ends the entry motion
  const close = toast.locator(".notif-toast__close");
  await expect(async () => {
    const box = (await close.boundingBox())!;
    const hit = await page.evaluate(
      ([x, y]) => document.elementFromPoint(x!, y!)?.closest(".notif-toast__close") !== null,
      [box.x + box.width / 2, box.y - 6],
    );
    expect(hit).toBe(true);
  }).toPass();
});

test("@CORE-548 AC2 hovering pauses the ring", async ({ page }) => {
  const toast = await failedSignInToast(page);
  await toast.hover();
  const state = await toast.evaluate((el) => getComputedStyle(el.querySelector(".notif-toast__ring-progress")!).animationPlayState);
  expect(state).toBe("paused");
});

test("@CORE-548 AC3 reduced motion keeps the ring and glow still", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const toast = await failedSignInToast(page);
  expect(await toast.evaluate(animation, ".notif-toast__ring-progress")).toBe("none");
  expect(await toast.evaluate(animation, ".notif-toast__glow")).toBe("none");
});
