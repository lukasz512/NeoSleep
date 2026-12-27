import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

// Real backend, no harness page (CORE-670): the owner Panel reads the work board and the doctors table.
test.skip(({ browserName }) => browserName !== "chromium", "one browser is enough for a data-path check");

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

test("@CORE-670 AC1 AC2 AC3 AC6 the Panel lists what waits for the owner and ends with the doctors summary", async ({ page }) => {
  const headers = { Authorization: `Bearer ${await login(page)}` };
  const stamp = Date.now().toString(36);
  const make = async (title: string, status: string, labels: string[]) => {
    const res = await page.request.post("/api/v1/platform/work/items", { data: { team: "CORE", title, status, labels }, headers });
    expect(res.status(), await res.text()).toBe(201);
    return ((await res.json()) as { item: { key: string } }).item.key;
  };
  const review = await make(`E2E review ${stamp}`, "needs_review", []);
  const decision = await make(`E2E decision ${stamp}`, "to_spec", ["decision"]);
  // The Panel lists exactly these items, so they must not stay on the real owner's queue after the run.
  const cancel = async (key: string) => page.request.patch(`/api/v1/platform/work/items/${key}`, { data: { status: "canceled" }, headers });

  await page.goto("/dashboard");
  const rows = page.getByTestId("owner-development-row");
  // The newest rows sit behind the fold when the queue is long.
  const more = page.getByTestId("owner-development-more");
  await expect(rows.first()).toBeVisible({ timeout: 20_000 });
  if (await more.isVisible()) await more.click();
  await expect(rows.filter({ hasText: review })).toContainText("Artifact", { timeout: 20_000 });
  await expect(rows.filter({ hasText: decision })).toContainText("Decision");
  await expect(page.getByTestId("count-building")).toBeVisible();
  await expect(page.getByTestId("count-needs-review")).toBeVisible();
  await expect(page.getByTestId("count-done-week")).toBeVisible();

  // Doctors is the last section of the Panel.
  await expect(page.getByTestId("doctors-total")).toBeVisible();
  const last = await page.locator(".owner-panel__section").last().getAttribute("data-testid");
  expect(last).toBe("owner-doctors");
  await cancel(review);
  await cancel(decision);
});

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("@CORE-670 AC8 on a phone the Panel has no sideways scroll and each queue row stacks", async ({ page }) => {
    const headers = { Authorization: `Bearer ${await login(page)}` };
    const res = await page.request.post("/api/v1/platform/work/items", { data: { team: "CORE", title: `E2E phone ${Date.now().toString(36)}`, status: "needs_review", labels: [] }, headers });
    expect(res.status(), await res.text()).toBe(201);
    const key = ((await res.json()) as { item: { key: string } }).item.key;
    await page.goto("/dashboard");
    const row = page.getByTestId("owner-development-row").first();
    await expect(row).toBeVisible({ timeout: 20_000 });
    const wide = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      return Array.from(document.querySelectorAll("body *"))
        .filter((el) => el.getBoundingClientRect().right > vw + 0.5)
        .slice(0, 6)
        .map((el) => `${el.tagName}.${String(el.className).slice(0, 60)} right=${Math.round(el.getBoundingClientRect().right)} vw=${vw}`);
    });
    expect(wide, "elements wider than the phone viewport").toEqual([]);
    const [title, action] = await Promise.all([row.locator(".owner-panel__row-title").boundingBox(), row.locator(".owner-panel__action").boundingBox()]);
    expect(title && action && action.y > title.y).toBe(true);
    await page.waitForTimeout(4000); // let the entry splash clear for the screenshot
    await page.getByTestId("owner-development").scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, -80));
    await page.screenshot({ path: "../../docs/worker-screenshots/CORE-670/after-390.png" });
    await page.request.patch(`/api/v1/platform/work/items/${key}`, { data: { status: "canceled" }, headers });
  });
});
