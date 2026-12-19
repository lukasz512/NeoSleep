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
import BridgeRunnerGame from "../components/BridgeRunnerGame.vue";
import { useAuthStore } from "../stores/auth";
import source from "../components/BridgeRunnerGame.vue?raw";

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

  it("@CORE-568 AC1 the 404 page shows the 404 character, the game and a way out", () => {
    const w = mountView(NotFoundView);
    expect(w.find(".app-mascot--not-found").exists()).toBe(true);
    expect(w.text()).toContain(en["app.errorPage.notFound.title"]);
    expect(w.find("[data-testid=bridge-game]").exists()).toBe(true);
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

  it("@CORE-568 AC4 the 500 page shows the error character with Try again and Go home", () => {
    const w = mountView(ServerErrorView);
    expect(w.find(".app-mascot--error").exists()).toBe(true);
    expect(w.text()).toContain(en["app.errorPage.serverError.title"]);
    expect(w.find("[data-testid=error-retry]").exists()).toBe(true);
    expect(w.find("[data-testid=error-go-home]").exists()).toBe(true);
  });

  it("@CORE-568 AC4 Try again reloads the screen that failed", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { assign });
    await mountView(ServerErrorView).find("[data-testid=error-retry]").trigger("click");
    expect(assign).toHaveBeenCalledWith("/patients/42");
  });

  it("@CORE-568 AC2 Space starts the run and the score counts up; a tap does too", async () => {
    const w = mount(BridgeRunnerGame, { global: { plugins: [createI18n({ legacy: false, locale: "en", messages: { en, pl, mx } })] } });
    expect(w.find("[data-testid=bridge-hint]").exists()).toBe(true);
    await w.find("button").trigger("keydown", { code: "Space" });
    await vi.advanceTimersByTimeAsync(600);
    expect(w.find("[data-testid=bridge-hint]").exists()).toBe(false);
    expect(Number(/\d+/.exec(w.find("[data-testid=bridge-score]").text())?.[0])).toBeGreaterThan(0);
  });

  it("@CORE-568 AC3 running without jumping ends in a fall with Try again, and a press restarts", async () => {
    const w = mount(BridgeRunnerGame, { global: { plugins: [createI18n({ legacy: false, locale: "en", messages: { en, pl, mx } })] } });
    await w.find("button").trigger("keydown", { code: "Space" });
    await vi.advanceTimersByTimeAsync(8000);
    expect(w.find("[data-testid=bridge-over]").exists()).toBe(true);
    await w.find("button").trigger("pointerdown");
    expect(w.find("[data-testid=bridge-over]").exists()).toBe(false);
  });

  it("@CORE-568 AC5 the game never starts by itself and is labelled for screen readers", async () => {
    const w = mount(BridgeRunnerGame, { global: { plugins: [createI18n({ legacy: false, locale: "en", messages: { en, pl, mx } })] } });
    await vi.advanceTimersByTimeAsync(3000);
    expect(w.find("[data-testid=bridge-hint]").exists()).toBe(true);
    expect(w.find("button").attributes("aria-label")).toBe(en["app.errorPage.game.label"]);
    expect(source).not.toMatch(/animation:/);
  });

  it("@CORE-568 AC6 both pages read in PL and MX", () => {
    expect(mountView(NotFoundView, "pl").text()).toContain(pl["app.errorPage.notFound.title"]);
    expect(mountView(ServerErrorView, "mx").text()).toContain(mx["app.errorPage.serverError.title"]);
  });
});
