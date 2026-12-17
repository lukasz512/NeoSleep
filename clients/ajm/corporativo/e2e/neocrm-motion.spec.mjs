// Real-browser check of CORE-511 (AC4, AC6, AC7) against a running dev server:
//   pnpm exec vite --port 5190   (in clients/ajm/corporativo)
//   node e2e/neocrm-motion.spec.mjs [outDir]
// Playwright comes from apps/pwa's install. Exits 1 on the first failed expectation.
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";

const require = createRequire(new URL("../../../../apps/pwa/package.json", import.meta.url));
const { chromium } = require("@playwright/test");
const URL_ = process.env.NEOCRM_URL ?? "http://localhost:5190/neocrm/";
const out = process.argv[2] ?? ".";
mkdirSync(out, { recursive: true });

let failed = 0;
const check = (name, ok) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}`);
  if (!ok) failed++;
};

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

// AC4 AC6: a normal reader gets the two switches; sound starts off; play walks the page and stops on a wheel
{
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  await page.goto(URL_);
  await page.waitForSelector(".ctl", { timeout: 15000 });
  check("@CORE-511 AC6 play button is there", await page.locator(".ctl__play").isVisible());
  check("@CORE-511 AC4 sound starts off", (await page.locator(".ctl__sound").getAttribute("aria-pressed")) === "false");
  await page.locator(".ctl__sound").click();
  check("@CORE-511 AC4 toggle turns sound on", (await page.locator(".ctl__sound").getAttribute("aria-pressed")) === "true");
  await page.screenshot({ path: `${out}/controls-desktop.png` });
  const y0 = await page.evaluate(() => window.scrollY);
  await page.locator(".ctl__play").click();
  await page.waitForTimeout(5000);
  const y1 = await page.evaluate(() => window.scrollY);
  check("@CORE-511 AC6 play scrolls the page by itself", y1 > y0 + 20);
  await page.mouse.move(640, 400);
  await page.mouse.wheel(0, 50);
  await page.waitForFunction(() => document.querySelector(".ctl__play")?.getAttribute("aria-pressed") === "false", null, { timeout: 4000 }).catch(() => {});
  check("AC6 a wheel stops the walk", (await page.locator(".ctl__play").getAttribute("aria-pressed")) === "false");
  // AC3: stamp press, hit-stop and shake happen on a clock; scroll to the stamp and watch the page shake
  const total = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
  const seen = new Set();
  for (let y = total * 0.55; y < total; y += total * 0.02) {
    await page.evaluate((v) => window.scrollTo(0, v), y);
    await page.waitForTimeout(120);
    seen.add(await page.evaluate(() => document.querySelector(".ncrm")?.style.translate ?? ""));
  }
  console.log("page translate values seen near the stamp:", [...seen].filter(Boolean).length);
  await page.screenshot({ path: `${out}/after-stamp-desktop.png` });
}

// AC5: a phone gets the switches too, and no page shake
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.goto(URL_);
  await page.waitForSelector(".ctl", { timeout: 15000 });
  check("@CORE-511 AC5 phone has the play button", await page.locator(".ctl__play").isVisible());
  await page.screenshot({ path: `${out}/controls-phone.png` });
  await ctx.close();
}

// AC7: reduced motion gets none of it
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto(URL_);
  await page.waitForTimeout(2500);
  check("@CORE-511 AC7 reduced motion: no play button", (await page.locator(".ctl__play").count()) === 0);
  check("@CORE-511 AC7 reduced motion: no sound toggle", (await page.locator(".ctl__sound").count()) === 0);
  await ctx.close();
}

await browser.close();
process.exit(failed ? 1 : 0);
