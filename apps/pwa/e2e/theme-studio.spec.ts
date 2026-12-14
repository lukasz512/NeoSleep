import { mkdirSync, rmdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, E2E_EMAIL, e2ePassword } from "./credentials";

/** CORE-449: the admin Theme studio. Real API and Postgres. Chromium only. */
test.skip(({ browserName }) => browserName !== "chromium", "app logic only, not browser-engine-dependent");
test.use({ viewport: { width: 1280, height: 800 } });

async function signIn(page: Page, email: string = E2E_ADMIN_EMAIL) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

async function openStudio(page: Page) {
  await page.getByRole("button", { name: "User menu" }).first().click();
  await page.getByTestId("user-menu-app-theme").click();
  await expect(page.getByTestId("theme-preset-ocean")).toBeVisible();
}

const primaryVar = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--pwa-primary").trim().toLowerCase());

/**
 * The theme is one value for the whole tenant, so tests that save or reset it must not overlap
 * (parallel workers, repeat-each). A directory is an atomic cross-process lock.
 */
const LOCK = join(tmpdir(), "neo-e2e-theme-lock");
async function withThemeLock(page: Page, body: () => Promise<void>) {
  for (let waited = 0; ; waited += 100) {
    try {
      mkdirSync(LOCK);
      break;
    } catch {
      try {
        if (Date.now() - statSync(LOCK).mtimeMs > 60_000) rmdirSync(LOCK); // abandoned by a crashed worker
      } catch {
        /* released meanwhile */
      }
      if (waited > 120_000) throw new Error("theme lock not released");
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  try {
    await page.request.delete("/api/v1/config/theme");
    await body();
  } finally {
    await page.request.delete("/api/v1/config/theme").catch(() => undefined);
    rmdirSync(LOCK);
  }
}

test("@CORE-449 AC1 a saved preset repaints the app and survives a reload", async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page);
  await withThemeLock(page, async () => {
    await openStudio(page);
    await page.getByTestId("theme-preset-ocean").click();
    await expect.poll(() => primaryVar(page)).toBe("#1d5fa8");
    await page.getByTestId("theme-save").click();
    await page.reload();
    await expect.poll(() => primaryVar(page)).toBe("#1d5fa8");
  });
});

test("@CORE-449 AC2 Reset puts the NeoSleep teal back, also after a reload", async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page);
  await withThemeLock(page, async () => {
    await openStudio(page);
    await page.getByTestId("theme-preset-plum").click();
    await page.getByTestId("theme-save").click();
    await expect.poll(() => primaryVar(page)).toBe("#7a3e9d");
    await page.getByTestId("theme-reset").click();
    await page.reload();
    await expect.poll(() => primaryVar(page)).not.toBe("#7a3e9d");
    await expect(page.locator("style#tenant-theme")).toHaveCount(0);
  });
});

test("@CORE-449 AC3 the account menu shows the Theme entry to an admin", async ({ page }) => {
  await signIn(page);
  await page.getByRole("button", { name: "User menu" }).first().click();
  await expect(page.getByTestId("user-menu-app-theme")).toBeVisible();
});

test("@CORE-449 AC3 a rep's account menu has no Theme entry", async ({ page }) => {
  await signIn(page, E2E_EMAIL);
  await page.getByRole("button", { name: "User menu" }).first().click();
  await expect(page.getByTestId("user-menu-report-problem")).toBeVisible();
  await expect(page.getByTestId("user-menu-app-theme")).toHaveCount(0);
});

test("@CORE-449 AC4 a primary too light to read is flagged and not saved", async ({ page }) => {
  await signIn(page);
  await openStudio(page);
  await page.getByTestId("theme-primary").fill("#f5f5f5");
  await expect(page.getByTestId("theme-primary-error")).toBeVisible();
  await expect(page.getByTestId("theme-save")).toBeDisabled();
});

test("@CORE-449 AC5 the button text color stays readable after picking a light secondary", async ({ page }) => {
  await signIn(page);
  await openStudio(page);
  await page.getByTestId("theme-secondary").fill("#ffd54f");
  await expect(page.getByTestId("theme-contrast")).toBeVisible();
  const ratio = await page.getByTestId("theme-contrast").innerText();
  const numbers = (ratio.match(/\d+(\.\d+)?/g) ?? []).map(Number);
  expect(Math.max(...numbers)).toBeGreaterThanOrEqual(4.5);
});

const rootVar = (page: Page, name: string) =>
  page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);

test("@CORE-509 AC1 @CORE-509 AC6 the Aurora preset glows behind the sheet and survives a reload", async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page);
  await withThemeLock(page, async () => {
    await openStudio(page);
    await expect(page.getByTestId("theme-preset-aurora")).toBeVisible();
    await page.getByTestId("theme-preset-aurora").click();
    await expect(page.locator("html")).toHaveAttribute("data-look", "aurora");
    expect(await rootVar(page, "--pwa-aurora")).toContain("radial-gradient");
    await page.getByTestId("theme-save").click();
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-look", "aurora");
    const bg = await page.evaluate(
      () => getComputedStyle(document.querySelector(".v-application.layout-root")!).backgroundImage,
    );
    expect(bg).toContain("radial-gradient");
  });
});

test("@CORE-509 AC4 @CORE-509 AC5 roundness and intensity visibly change the sheet and the glow", async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page);
  await withThemeLock(page, async () => {
    await openStudio(page);
    await page.getByTestId("theme-preset-aurora").click();
    await page.getByTestId("theme-radius").fill("0");
    await expect.poll(() => rootVar(page, "--pwa-sheet-radius")).toBe("0px");
    const glow = await rootVar(page, "--pwa-aurora");
    await page.getByTestId("theme-intensity").fill("40");
    await expect.poll(() => rootVar(page, "--pwa-aurora")).not.toBe(glow);
  });
});

test("@CORE-509 AC2 @CORE-509 AC3 the light twin is pale and the secondary is published for avatars and links", async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page);
  await withThemeLock(page, async () => {
    await openStudio(page);
    await page.getByTestId("theme-preset-aurora").click();
    await expect.poll(async () => (await rootVar(page, "--pwa-secondary")).toLowerCase()).toBe("#ff6fb1");
    expect(await rootVar(page, "--pwa-secondary-text")).toMatch(/^#[0-9a-f]{6}$/i);
    expect(await rootVar(page, "--pwa-aurora")).toContain("radial-gradient");
  });
});
