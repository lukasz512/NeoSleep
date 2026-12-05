import { describe, it, expect, vi, afterEach } from "vitest";
import { mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createI18n } from "vue-i18n";
import { ref } from "vue";
import en from "@i18n/en.json";

vi.mock("vue-router", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("../composables/useVisibleNavRoutes", () => ({
  useVisibleNavRoutes: () => ({ visibleNavItems: ref([]) }),
}));
const state = ref<"idle" | "intro" | "breath">("idle");
vi.mock("../composables/useSearchHint", () => ({ useSearchHint: () => ({ state }) }));

import { useAuthStore } from "../stores/auth";
import GlobalSearch from "./GlobalSearch.vue";

let wrapper: VueWrapper | undefined;
afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  document.body.innerHTML = "";
  state.value = "idle";
});

function mountSearch() {
  const pinia = createPinia();
  setActivePinia(pinia);
  useAuthStore().$patch({ user: { id: "u1", role: "admin" } as never });
  const i18n = createI18n({ legacy: false, locale: "en", messages: { en: en as never }, missingWarn: false });
  wrapper = mount(GlobalSearch, { global: { plugins: [pinia, i18n] }, attachTo: document.body });
  return wrapper;
}

describe("GlobalSearch trigger", () => {
  it("@CORE-351 AC1 idle trigger is the icon only: no text, no shortcut chip", () => {
    const w = mountSearch();
    const trigger = w.get("[data-testid=gs-trigger]");
    expect(trigger.text()).toBe("");
    expect(trigger.find("kbd").exists()).toBe(false);
    expect(trigger.attributes("aria-label")).toBe("Search");
  });

  it("@CORE-351 AC1 the shortcut chip appears only inside the open palette", async () => {
    const w = mountSearch();
    expect(document.body.querySelector("kbd")).toBeNull();
    await w.get("[data-testid=gs-trigger]").trigger("click");
    const chip = document.body.querySelector("[data-testid=gs-shortcut]");
    expect(chip?.textContent).toMatch(/⌘K|Ctrl K/);
    expect(document.body.querySelector("[role=dialog]")?.contains(chip)).toBe(true);
  });

  it("@CORE-351 AC2 intro and breath are exposed as a state class on the trigger", () => {
    const w = mountSearch();
    const trigger = w.get("[data-testid=gs-trigger]");
    expect(trigger.classes()).not.toContain("gs-trigger--intro");
    state.value = "intro";
    return w.vm.$nextTick().then(() => {
      expect(trigger.classes()).toContain("gs-trigger--intro");
      state.value = "breath";
      return w.vm.$nextTick().then(() => expect(trigger.classes()).toContain("gs-trigger--breath"));
    });
  });
});
