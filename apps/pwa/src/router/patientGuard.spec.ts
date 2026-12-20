import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { setActivePinia, createPinia } from "pinia";
import router from "./index";

/** NEO-335 AC8: a patient lands on /p and never sees a staff view; staff never see /p. */
describe("patient router guard", () => {
  afterEach(() => vi.unstubAllGlobals());

  beforeEach(async () => {
    setActivePinia(createPinia());
    localStorage.clear();
    await router.push("/partner-register");
  });

  it("@NEO-335 AC8 a signed-out visitor on /p is sent to /p/login and keeps the way back", async () => {
    await router.push("/p");
    expect(router.currentRoute.value.path).toBe("/p/login");
    expect(router.currentRoute.value.query.redirect).toBe("/p");
  });

  it("@NEO-335 AC8 a patient session opens /p, is sent away from /p/login, and cannot open a staff view", async () => {
    // The patient's stored refresh token turns into a session when the guard restores it.
    localStorage.setItem("app-patient-refresh-token", "stored-refresh");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ token: "access", refresh_token: "next-refresh" }), { status: 200 })),
    );
    await router.push("/p");
    expect(router.currentRoute.value.path).toBe("/p");

    await router.push("/p/login");
    expect(router.currentRoute.value.path).toBe("/p");

    await router.push("/patients");
    expect(router.currentRoute.value.path).toBe("/p");
  });
});
