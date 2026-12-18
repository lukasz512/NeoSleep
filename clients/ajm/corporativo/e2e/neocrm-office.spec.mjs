// Real-browser check of CORE-535 against a running dev server:
//   pnpm exec vite --port 5195   (in clients/ajm/corporativo)
//   NEOCRM_URL=http://localhost:5195/neocrm/ node e2e/neocrm-office.spec.mjs
// Playwright comes from apps/pwa's install. Exits 1 when an expectation fails.
import { createRequire } from "node:module";

const require = createRequire(new URL("../../../../apps/pwa/package.json", import.meta.url));
const { chromium } = require("@playwright/test");
const URL_ = process.env.NEOCRM_URL ?? "http://localhost:5195/neocrm/";

let failed = 0;
const check = (name, ok) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}`);
  if (!ok) failed++;
};

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

for (const width of [1280, 390]) {
  const page = await (await browser.newContext({ viewport: { width, height: 800 } })).newPage();
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(URL_);
  await page.waitForSelector("[data-factory]", { timeout: 120000 });

  const top = await page.locator("[data-factory]").evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  const span = await page.locator("[data-factory]").evaluate((el) => el.offsetHeight - window.innerHeight);
  const steps = new Set();
  for (const p of [0.05, 0.5, 0.95]) {
    await page.evaluate((y) => window.scrollTo(0, y), top + span * p);
    await page.waitForTimeout(1500);
    steps.add(await page.locator(".fac__step").innerText());
  }
  check(`@CORE-535 AC1 scrolling walks the office story (${width}px)`, steps.size === 3);
  const box = await page.locator(".fac__canvas").boundingBox();
  check(`@CORE-535 AC2 the office is full width (${width}px)`, box !== null && box.width >= width - 20 && box.height >= 600);

  await page.locator("[data-brand-studio]").scrollIntoViewIfNeeded();
  await page.locator('.bs__controls [data-brand="1"]').dispatchEvent("click"); // software WebGL is too slow for the "stable" wait
  check(`@CORE-535 AC5 a brand dot re-themes the page (${width}px)`, (await page.evaluate(() => document.documentElement.dataset.ncrmBrand)) === "1");
  const stage = await page.locator(".bs__stage").boundingBox();
  const controls = await page.locator(".bs__controls").boundingBox();
  check(`@CORE-535 AC6 the controls sit under the shop (${width}px)`, stage !== null && controls !== null && controls.y >= stage.y + stage.height - 1);
  check(`no horizontal scroll (${width}px)`, (await page.evaluate(() => document.documentElement.scrollWidth)) <= width);
  check(`no page errors (${width}px)`, errors.length === 0);
  await page.context().close(); // frees the WebGL contexts before the next size
}

{
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" })).newPage();
  await page.goto(URL_);
  await page.waitForSelector("#security .layer__label", { timeout: 120000 });
  check("@CORE-535 AC3 reduced motion keeps the still layers diagram", (await page.locator("[data-factory]").count()) === 0);
}

await browser.close();
process.exit(failed ? 1 : 0);
