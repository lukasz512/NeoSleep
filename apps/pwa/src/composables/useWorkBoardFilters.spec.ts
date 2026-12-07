import { describe, expect, it } from "vitest";
import { createRouter, createMemoryHistory } from "vue-router";
import { defineComponent, nextTick } from "vue";
import { mount } from "@vue/test-utils";
import { useWorkBoardFilters, queryList, type WorkBoardFilters } from "./useWorkBoardFilters";

async function setup(search = "") {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/board", component: { template: "<div />" } }],
  });
  await router.push(`/board${search}`);
  let filters!: WorkBoardFilters;
  mount(
    defineComponent({
      setup() {
        filters = useWorkBoardFilters();
        return () => null;
      },
    }),
    { global: { plugins: [router] } },
  );
  return { router, filters };
}

describe("useWorkBoardFilters @CORE-336", () => {
  it("@CORE-336 AC1 reads the filters from the URL", async () => {
    const { filters } = await setup("?team=api&sessions=1&sort=label&labels=a&labels=b");
    expect(filters.team.value).toBe("api");
    expect(filters.sessionsOnly.value).toBe(true);
    expect(filters.sort.value).toBe("label");
    expect(filters.selectedLabels.value).toEqual(["a", "b"]);
  });

  it("@CORE-336 AC2 keeps the last of several quick changes in the URL and the other keys intact", async () => {
    const { router, filters } = await setup("?item=CORE-1");
    filters.selectedLabels.value = ["api"];
    await nextTick();
    filters.selectedLabels.value = [];
    await nextTick();
    filters.sessionsOnly.value = true;
    await nextTick();
    await filters.urlSettled();
    expect(router.currentRoute.value.query.labels).toBeUndefined();
    expect(router.currentRoute.value.query.sessions).toBe("1");
    expect(router.currentRoute.value.query.item).toBe("CORE-1");
  });

  it("@CORE-336 AC3 queues patchQuery writes in order", async () => {
    const { router, filters } = await setup();
    filters.patchQuery({ item: "A" });
    filters.patchQuery({ item: undefined });
    await filters.urlSettled();
    expect(router.currentRoute.value.query.item).toBeUndefined();
  });

  it("queryList drops empty and non-string values", () => {
    expect(queryList(["a", "", null])).toEqual(["a"]);
    expect(queryList(undefined)).toEqual([]);
  });
});
