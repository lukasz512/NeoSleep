// Real-browser check of CORE-627 against a running dev server and a running API:
//   pnpm exec vite --port 5195   (in clients/ajm/corporativo, with VITE_API_URL=http://localhost:3001)
//   NEOCRM_URL=http://localhost:5195/neocrm/ NEOCRM_API=http://localhost:3001 node e2e/neocrm-askane.spec.mjs
// Playwright comes from apps/pwa's install. Exits 1 when an expectation fails.
import { createRequire } from "node:module";

const require = createRequire(new URL("../../../../apps/pwa/package.json", import.meta.url));
const { chromium } = require("@playwright/test");
const URL_ = process.env.NEOCRM_URL ?? "http://localhost:5195/neocrm/";
const API = process.env.NEOCRM_API ?? "http://localhost:3001";

let failed = 0;
const check = (name, ok) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}`);
  if (!ok) failed++;
};

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
for (const width of [1280, 390]) {
  const page = await (await browser.newContext({ viewport: { width, height: 900 } })).newPage();
  page.setDefaultTimeout(120000);
  const slotCalls = [];
  page.on("request", (r) => r.url().includes("/booking/slots") && slotCalls.push(r.url()));
  await page.goto(URL_);
  await page.waitForSelector("#services");
  check(`@CORE-627 AC4 no slot request before the visitor opens the booking (${width}px)`, slotCalls.length === 0);

  const hrefBefore = await page.locator("#demo a.btn--warm").getAttribute("href");
  await page.locator('[data-service="import"]').click();
  check(`@CORE-627 AC1 a card goes into the brief (${width}px)`, (await page.locator('[data-service="import"]').getAttribute("aria-pressed")) === "true");
  check(`@CORE-627 AC2 the brief shows in the mail link (${width}px)`, (await page.locator("#demo a.btn--warm").getAttribute("href")) !== hrefBefore);
  check(`@CORE-627 AC7 no team block while the list is empty (${width}px)`, (await page.locator("#team").count()) === 0);
  check(`@CORE-627 AC8 the refer block has one button and no percentage (${width}px)`, (await page.locator("#refer a, #refer button").count()) === 1 && !(await page.locator("#refer").innerText()).includes("%"));

  await page.locator("[data-book-open]").scrollIntoViewIfNeeded();
  await page.locator("[data-book-open]").click();
  await page.waitForSelector(".book__pick, .book__msg");
  check(`@CORE-627 AC4 slots load once the booking is opened (${width}px)`, slotCalls.length === 1 && slotCalls[0].startsWith(API));
  check(`@CORE-627 AC9 booking targets are at least 44 px (${width}px)`, await page.locator(".book__pick").evaluateAll((els) => els.every((e) => e.getBoundingClientRect().height >= 44)));
  check(`@CORE-627 AC9 no sideways scroll (${width}px)`, await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  if (process.env.SHOTS) {
    await page.locator("#services").screenshot({ path: `${process.env.SHOTS}/services-${width}.png` });
    await page.locator("#demo").screenshot({ path: `${process.env.SHOTS}/demo-${width}.png` });
  }
}
await browser.close();
process.exit(failed ? 1 : 0);
