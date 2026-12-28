import { test, expect, type Page } from "@playwright/test";

/**
 * CORE-657: the login screen's Lighthouse accessibility and SEO findings.
 * Real browser against the dev server; no sign-in needed (the page is public).
 */
test.skip(({ browserName }) => browserName !== "chromium", "computed styles and served files, not engine-dependent");

/** sRGB relative luminance of "rgb(r, g, b)" or "rgba(r, g, b, a)". */
function luminance(rgb: number[]): number {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: number[], b: number[]): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Text colour of the version label composited over its own background and the pixel behind it. */
async function versionContrast(page: Page): Promise<number> {
  const box = await page.locator(".auth-view__app-version").boundingBox();
  if (!box) throw new Error("version label has no box");
  const shot = await page.screenshot({ clip: { x: box.x, y: box.y, width: box.width, height: box.height } });
  const result = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, c.width, c.height).data;
    let lo = 255 * 3;
    let hi = 0;
    let loRgb = [0, 0, 0];
    let hiRgb = [255, 255, 255];
    for (let i = 0; i < px.length; i += 4) {
      const s = px[i] + px[i + 1] + px[i + 2];
      if (s < lo) { lo = s; loRgb = [px[i], px[i + 1], px[i + 2]]; }
      if (s > hi) { hi = s; hiRgb = [px[i], px[i + 1], px[i + 2]]; }
    }
    return { loRgb, hiRgb };
  }, shot.toString("base64"));
  // Darkest vs lightest pixel inside the label's box: the text against the ground it sits on.
  return contrast(result.loRgb, result.hiRgb);
}

for (const scheme of ["light", "dark"] as const) {
  test(`@CORE-657 AC1 the version label is readable in the ${scheme} theme`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: scheme });
    const page = await ctx.newPage();
    await page.goto("/login");
    const label = page.locator(".auth-view__app-version");
    await expect(label).toHaveCount(1);
    await expect(label).toHaveCSS("opacity", "0.9");
    const ratio = await versionContrast(page);
    expect(ratio).toBeGreaterThanOrEqual(4.5);
    await ctx.close();
  });
}

test("@CORE-657 AC2 the @ button in the email field is a 24 px target and the field keeps its height", async ({ page }) => {
  await page.goto("/login");
  const btn = page.locator(".auth-view__at-btn").first();
  await expect(btn).toBeVisible();
  // The card animates in, so measure the CSS box, which the entrance transform does not change.
  const size = await btn.evaluate((el) => ({ w: (el as HTMLElement).offsetWidth, h: (el as HTMLElement).offsetHeight }));
  expect(size.w).toBeGreaterThanOrEqual(24);
  expect(size.h).toBeGreaterThanOrEqual(24);
  const fieldH = await page.locator(".v-field").first().evaluate((el) => (el as HTMLElement).offsetHeight);
  expect(fieldH).toBeLessThanOrEqual(58);
});

test("@CORE-657 AC3 the page has a meta description", async ({ page }) => {
  await page.goto("/login");
  const content = await page.locator('meta[name="description"]').getAttribute("content");
  expect((content ?? "").length).toBeGreaterThan(40);
  // White label: the shared shell names no tenant or brand.
  expect(content ?? "").not.toMatch(/neosleep/i);
});

test("@CORE-657 AC4 robots.txt is plain text and allows /login", async ({ request }) => {
  const res = await request.get("/robots.txt");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("text/plain");
  const body = await res.text();
  expect(body).toMatch(/User-agent:\s*\*/i);
  expect(body).not.toMatch(/Disallow:\s*\/\s*$/m);
  expect(body).not.toContain("<html");
});
