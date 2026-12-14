// CORE-492: an older, slower answer must never overwrite a newer one.
import { describe, it, expect, beforeEach, vi } from "vitest";
import { defineComponent } from "vue";
import { mount } from "@vue/test-utils";
import { setActivePinia, createPinia } from "pinia";
import { setPrefsIdentity } from "@prefs";

const resolvers: Array<(r: Response) => void> = [];
vi.mock("vue-router", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (k: string) => k }) }));
vi.mock("./useApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./useApi")>()),
  apiFetch: vi.fn(() => new Promise<Response>((resolve) => resolvers.push(resolve))),
}));

import { useEntityList, clearListSnapshots } from "./useEntityList";

const json = (items: Record<string, unknown>[]) => new Response(JSON.stringify({ items, total: items.length }), { status: 200 });

describe("useEntityList › stale responses (CORE-492)", () => {
  beforeEach(() => {
    localStorage.clear();
    resolvers.length = 0;
    clearListSnapshots();
    setActivePinia(createPinia());
    setPrefsIdentity(null);
  });

  it("@CORE-492 AC1 a slow first answer does not replace the newer filtered one", async () => {
    let list!: ReturnType<typeof useEntityList>;
    const wrapper = mount(
      defineComponent({
        setup() {
          list = useEntityList({
            viewId: "stale",
            apiEndpoint: "/api/v1/x",
            filterDefinitions: [{ key: "role", labelKey: "x", type: "select", default: "" }],
            filterParamKeys: ["role"],
            i18n: { errorLoad: "x" },
            cacheable: false,
          });
          return () => null;
        },
      }),
    );
    await vi.waitFor(() => expect(resolvers.length).toBe(1));
    const second = list.loadData();
    await vi.waitFor(() => expect(resolvers.length).toBe(2));
    resolvers[1](json([{ id: "filtered" }]));
    await second;
    resolvers[0](json([{ id: "a" }, { id: "b" }]));
    await new Promise((r) => setTimeout(r, 20));
    expect(list.items.value).toEqual([{ id: "filtered" }]);
    expect(list.loading.value).toBe(false);
    wrapper.unmount();
  });
});
