import { test, expect, type Page } from "@playwright/test";
import { E2E_ADMIN_EMAIL, e2ePassword } from "./credentials";

// Real backend, no harness page: a ticket with an AC map is created through the API and read on the board.
test.skip(({ browserName }) => browserName !== "chromium", "one browser is enough for a data-path check");

/** Logs in through the form and returns the access token (memory-only in the app, so read it off the response). */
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

test("@CORE-329 AC6 the board dialog shows the AC → tests map and the missing-tests alert", async ({ page }) => {
  const headers = { Authorization: `Bearer ${await login(page)}` };
  const created = await page.request.post("/api/v1/platform/work/items", {
    data: { team: "CORE", title: "E2E AC map ticket", status: "backlog" },
    headers,
  });
  expect(created.status(), await created.text()).toBe(201);
  const {
    item: { key },
  } = (await created.json()) as { item: { key: string } };

  const patched = await page.request.patch(`/api/v1/platform/work/items/${key}`, {
    data: {
      status: "needs_review",
      ac_map: [
        { ac: "AC1", tests: [{ name: "@E2E AC1 works", file: "apps/api/x.spec.ts", status: "pass" }] },
        { ac: "AC2", tests: [] },
      ],
    },
    headers,
  });
  expect(patched.ok()).toBeTruthy();

  await page.goto(`/platform/board?item=${key}`);
  // A full reload re-runs the session refresh and loads the board before the dialog opens; give CI the same 20 s as the other slow-load specs.
  await expect(page.getByTestId("work-item-ac-map")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("work-item-ac-test").first()).toHaveAttribute("data-status", "pass");
  await expect(page.getByTestId("work-item-missing-tests")).toBeVisible();
});
