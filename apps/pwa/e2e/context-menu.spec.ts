import { test, expect, type Page } from "@playwright/test";
import { E2E_EMAIL, e2ePassword } from "./credentials";

/** CORE-380: the shared context menu stands out from the page, in both themes. Real API and Postgres. Chromium only. */
test.skip(
  ({ browserName }) => browserName !== "chromium",
  "app logic only, not browser-engine-dependent",
);

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

for (const scheme of ["dark", "light"] as const) {
  test(`@CORE-380 AC3 ${scheme}: the document tile menu has a border, a lifted surface and an icon gap`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await signIn(page);
    await page.goto("/resources");
    await page
      .getByTestId("resource-document-tile")
      .first()
      .getByTestId("document-menu")
      .click();
    const panel = page.locator(".app-menu.v-overlay__content");
    await expect(panel).toBeVisible();
    // The panel scales in; measure only once it has reached its full size.
    await expect
      .poll(() =>
        panel.evaluate(
          (el) => Math.abs(el.getBoundingClientRect().width - el.offsetWidth) < 0.5,
        ),
      )
      .toBe(true);
    const look = await panel.evaluate((el) => {
      const icon = el.querySelector(
        ".v-list-item__prepend > svg",
      ) as SVGElement;
      const label = el.querySelector(".v-list-item__content") as HTMLElement;
      return {
        border: getComputedStyle(el).borderTopWidth,
        panelBg: getComputedStyle(el).backgroundColor,
        panelImage: getComputedStyle(el).backgroundImage,
        shadow: getComputedStyle(el).boxShadow,
        pageBg: getComputedStyle(document.body).backgroundColor,
        gap:
          label.getBoundingClientRect().left -
          icon.getBoundingClientRect().right,
      };
    });
    expect(look.border).toBe("1px");
    // The glass sits on the panel itself (CORE-541): a tinted surface under a sheen.
    expect(look.panelImage).toContain("linear-gradient");
    expect(look.panelBg).not.toBe(look.pageBg);
    // The raised drop shadow of CORE-380 survives the glass rule.
    expect(look.shadow).toContain("rgba(0, 0, 0, 0.35) 0px 8px 24px");
    expect(look.gap).toBeGreaterThanOrEqual(14);
    await page.screenshot({ path: `test-results/context-menu-${scheme}.png` });
  });
}
