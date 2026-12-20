import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

test.skip(({ browserName }) => browserName !== "chromium", "shots");
test.use({ viewport: { width: 390, height: 844 } });
const OUT = "../../docs/worker-screenshots/CORE-584";
// Set SHOTS=1 to refresh the phone screenshots in docs/worker-screenshots/CORE-584.
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${OUT}/${name}.png` });
};
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==", "base64");

async function login(page: Page): Promise<string> {
  const loginResponse = page.waitForResponse((r) => r.url().endsWith("/api/v1/auth/login") && r.request().method() === "POST");
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  const { token } = (await (await loginResponse).json()) as { token: string };
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  return token;
}

test("@CORE-584 AC5 @CORE-595 AC4 @CORE-597 AC1 a screenshot is drawn on at phone width, and a Needs Review card opens its artifact with a big button", async ({ page }) => {
  test.setTimeout(150_000); // several full-page loads on a slow CI runner
  const headers = { Authorization: `Bearer ${await login(page)}` };
  await page.goto("/platform/board?new=1");
  await expect(page.getByTestId("work-item-dialog")).toBeVisible({ timeout: 20_000 });
  await page.getByTestId("work-item-title").locator("textarea").first().fill("Shot draft ticket");
  await page.getByTestId("work-item-note").locator("textarea").first().fill("Shot draft note");
  await page.waitForTimeout(700);
  await page.reload();
  await expect(async () => {
    if (!(await page.getByTestId("work-item-dialog").isVisible())) await page.keyboard.press("n");
    await expect(page.getByTestId("work-item-draft-restored")).toBeVisible({ timeout: 1_500 });
  }).toPass({ timeout: 30_000 });
  await shot(page, "draft-restored");
  await page.getByTestId("work-item-file").setInputFiles([{ name: "a.png", mimeType: "image/png", buffer: PNG }, { name: "b.png", mimeType: "image/png", buffer: PNG }]);
  await shot(page, "queued-screenshots");
  await page.getByTestId("work-item-draw").first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  await shot(page, "draw-button");
  await page.getByTestId("work-item-draw").first().click();
  const canvas = page.getByTestId("work-markup-canvas");
  await expect(canvas).toBeVisible();
  await page.waitForTimeout(900);
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + 40, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + 200, box.y + 140, { steps: 10 });
  await page.mouse.up();
  await shot(page, "pen-markup");
  await expect(page.getByTestId("work-markup-undo")).toBeEnabled();
  await page.getByTestId("work-markup-save").click();
  await expect(page.getByTestId("work-markup-canvas")).toHaveCount(0);

  // Artifact button: a real Needs Review ticket with an artifact and a CI link.
  const made = await page.request.post("/api/v1/platform/work/items", { headers, data: { team: "CORE", title: "Shot artifact ticket", problem: "p", change: "c", done_when: "d" } });
  expect(made.ok()).toBe(true);
  const key = ((await made.json()) as { item: { key: string } }).item.key;
  const moved = await page.request.patch(`/api/v1/platform/work/items/${key}`, {
    headers,
    data: { status: "needs_review", add_links: [{ kind: "artifact", url: "https://claude.ai/artifact/x" }, { kind: "ci", url: "https://github.com/x/y/actions/runs/1" }], before_after: "before: a, after: b" },
  });
  await page.goto("/platform/board");
  await page.getByRole("tab", { name: /Needs review/i }).click({ timeout: 40_000 });
  await expect(page.getByTestId("work-card-artifact-button").first()).toBeVisible({ timeout: 20_000 });
  await page.getByTestId("work-card-artifact-button").first().scrollIntoViewIfNeeded();
  await shot(page, "artifact-button");
});
