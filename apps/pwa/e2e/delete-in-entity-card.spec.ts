import { test, expect, type Page } from "@playwright/test";
import { E2E_EMAIL, e2ePassword } from "./credentials";

/** CORE-387: monochrome menu icons, and no Delete in list menus. Real API and Postgres. Chromium only. */
test.skip(
  ({ browserName }) => browserName !== "chromium",
  "app logic only, not browser-engine-dependent",
);

/** Signs in through the form and returns the access token (memory-only in the app, read off the response). */
async function signIn(page: Page): Promise<string> {
  const loginResponse = page.waitForResponse(
    (r) => r.url().endsWith("/api/v1/auth/login") && r.request().method() === "POST",
  );
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  const { token } = (await (await loginResponse).json()) as { token: string };
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  return token;
}

for (const scheme of ["dark", "light"] as const) {
  test(`@CORE-387 AC1 AC3 ${scheme}: the leads list menu has no Delete and its icons match the text colour`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme });
    const token = await signIn(page);
    const auth = { Authorization: `Bearer ${token}` };
    const created = await page.request.post("/api/v1/lead", {
      headers: auth,
      data: { first_name: "Menu", last_name: `Probe ${scheme}` },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
    const lead = (await created.json()) as { id: string };
    await page.goto("/leads");
    await page.getByRole("button", { name: "More actions" }).first().click();
    const panel = page.locator(".app-menu.v-overlay__content");
    await expect(panel).toBeVisible();
    await expect(panel.locator(".v-list-item")).not.toHaveCount(0);
    await expect(panel.getByText("Delete", { exact: false })).toHaveCount(0);
    const pairs = await panel.evaluate((el) =>
      [...el.querySelectorAll(".v-list-item")].map((item) => ({
        icon: getComputedStyle(item.querySelector(".v-list-item__prepend svg") as SVGElement).color,
        text: getComputedStyle(item.querySelector(".v-list-item-title") as HTMLElement).color,
      })),
    );
    expect(pairs.length).toBeGreaterThan(0);
    for (const p of pairs) expect(p.icon).toBe(p.text);
    await page.waitForTimeout(500); // let the menu open animation finish so the shot shows the items
    await page.screenshot({ path: `test-results/core-387-leads-menu-${scheme}.png` });
    await page.keyboard.press("Escape");
    await page.request.delete(`/api/v1/lead/${lead.id}`, { headers: auth });
  });
}
