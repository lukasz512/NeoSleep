// CORE-436: a list that mounts before the signed-in user is known (page reload) must
// refetch with the user's remembered filters/sort/page size once they are known.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { defineComponent } from "vue";
import { mount } from "@vue/test-utils";
import { setActivePinia, createPinia } from "pinia";
import { setPrefsIdentity, prefsKey, writePref } from "@prefs";

const requests: string[] = [];
vi.mock("vue-router", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (k: string) => k }) }));
vi.mock("./useApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./useApi")>()),
  apiFetch: vi.fn(async (url: string) => {
    requests.push(url);
    return new Response(JSON.stringify({ items: [], total: 0 }), { status: 200 });
  }),
}));

import { useEntityList, clearListSnapshots } from "./useEntityList";

const alice = { tenant: "acme", userId: "u-1" };

describe("useEntityList › restore after identity arrives (CORE-436)", () => {
  beforeEach(() => {
    localStorage.clear();
    requests.length = 0;
    clearListSnapshots();
    setActivePinia(createPinia());
    setPrefsIdentity(null);
  });
  afterEach(() => setPrefsIdentity(null));

  it("@CORE-436 AC1 refetches with the saved filters, sort and page size when the user becomes known", async () => {
    writePref(localStorage, prefsKey(alice, "view:users:filters"), { role: ["admin"] });
    writePref(localStorage, prefsKey(alice, "view:users:table"), { itemsPerPage: 25, sortBy: [{ key: "name", order: "asc" }] });
    let list!: ReturnType<typeof useEntityList>;
    const wrapper = mount(
      defineComponent({
        setup() {
          list = useEntityList({
            viewId: "users",
            apiEndpoint: "/api/v1/users",
            filterDefinitions: [{ key: "role", labelKey: "x", type: "select", default: "" }],
            filterParamKeys: ["role"],
            i18n: { errorLoad: "x" },
            cacheable: false,
          });
          return () => null;
        },
      }),
    );
    await vi.waitFor(() => expect(requests.length).toBe(1));
    expect(requests[0]).not.toContain("role=");

    setPrefsIdentity(alice);
    await vi.waitFor(() => expect(requests.length).toBe(2));
    const last = new URLSearchParams(requests.at(-1)!.split("?")[1]);
    expect(last.getAll("role")).toEqual(["admin"]);
    expect(last.get("limit")).toBe("25");
    expect(last.get("sortBy")).toBe("name");
    expect(list.filterState.value).toEqual({ role: ["admin"] });
    wrapper.unmount();
  });
});
