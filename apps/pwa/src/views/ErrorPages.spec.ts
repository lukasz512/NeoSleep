import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createI18n } from "vue-i18n";
import en from "@i18n/en.json";
import pl from "@i18n/pl.json";
import mx from "@i18n/mx.json";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import NotFoundView from "./NotFoundView.vue";
import ServerErrorView from "./ServerErrorView.vue";
import { useAuthStore } from "../stores/auth";

const back = vi.fn();
const push = vi.fn();
vi.mock("vue-router", () => ({
  useRouter: () => ({ back, push, resolve: (p: string) => ({ href: p }) }),
  useRoute: () => ({ query: { from: "/patients/42" } }),
  RouterLink: { template: "<a><slot /></a>" },
}));

function mountView(view: typeof NotFoundView, locale: "en" | "pl" | "mx" = "en") {
  const i18n = createI18n({ legacy: false, locale, messages: { en, pl, mx } });
  return mount(view, { global: { plugins: [i18n, createVuetify({ components, directives })] } });
}

describe("error pages", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    back.mockReset();
    push.mockReset();
    vi.useFakeTimers();
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => setTimeout(() => cb(performance.now()), 16) as unknown as number);
    vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("@CORE-568 AC1 the 404 page shows the 404 character and a way out", () => {
    const w = mountView(NotFoundView);
    expect(w.find(".app-mascot--not-found").exists()).toBe(true);
    expect(w.text()).toContain(en["app.errorPage.notFound.title"]);
    expect(w.find("[data-testid=error-go-home]").exists()).toBe(true);
  });

  it("@CORE-568 AC1 Go home leads to login when signed out and to the role's home when signed in; Go back goes back", async () => {
    const out = mountView(NotFoundView);
    await out.find("[data-testid=error-go-home]").trigger("click");
    expect(push).toHaveBeenLastCalledWith("/login");
    vi.spyOn(window.history, "length", "get").mockReturnValue(3);
    await out.find("[data-testid=error-go-back]").trigger("click");
    expect(back).toHaveBeenCalled();

    const auth = useAuthStore();
    auth.user = { id: "1", email: "a@b.c", role: "admin" } as never;
    auth.sessionChecked = true;
    const inn = mountView(NotFoundView);
    await inn.find("[data-testid=error-go-home]").trigger("click");
    expect(push).toHaveBeenLastCalledWith("/dashboard");
  });

  it("@CORE-568 AC1 signed in, the 404 sits in the app's own card (no second frame, no second logo) and the header has a title in every language", () => {
    const out = mountView(NotFoundView);
    expect(out.findComponent({ name: "AuthCard" }).exists()).toBe(true);
    expect(out.find("[data-testid=error-logo]").exists()).toBe(true);

    const auth = useAuthStore();
    auth.user = { id: "1", email: "a@b.c", role: "admin" } as never;
    auth.sessionChecked = true;
    const inn = mountView(NotFoundView);
    expect(inn.findComponent({ name: "AuthCard" }).exists()).toBe(false);
    expect(inn.find("[data-testid=error-logo]").exists()).toBe(false);
    for (const messages of [en, pl, mx] as Record<string, string>[]) {
      expect(messages["user.not-found.title"]?.length).toBeGreaterThan(0);
    }
  });

  it("@CORE-568 AC2 the 500 page shows the error character with Try again and Go home", () => {
    const w = mountView(ServerErrorView);
    expect(w.find(".app-mascot--error").exists()).toBe(true);
    expect(w.text()).toContain(en["app.errorPage.serverError.title"]);
    expect(w.find("[data-testid=error-retry]").exists()).toBe(true);
    expect(w.find("[data-testid=error-go-home]").exists()).toBe(true);
  });

  it("@CORE-568 AC2 Try again reloads the screen that failed", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { assign });
    await mountView(ServerErrorView).find("[data-testid=error-retry]").trigger("click");
    expect(assign).toHaveBeenCalledWith("/patients/42");
  });

  it("@CORE-568 AC3 both pages read in PL and MX", () => {
    expect(mountView(NotFoundView, "pl").text()).toContain(pl["app.errorPage.notFound.title"]);
    expect(mountView(ServerErrorView, "mx").text()).toContain(mx["app.errorPage.serverError.title"]);
  });
});
