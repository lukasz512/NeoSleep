import { describe, it, expect, beforeEach } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { nextTick } from "vue";
import { useSearchRecents, MAX_RECENTS } from "./useSearchRecents";
import { useAuthStore } from "../stores/auth";

const entry = (n: number, label = `Patient ${n}`) => ({
  key: `patient-${n}`,
  kind: "patient" as const,
  id: String(n),
  label,
  sublabel: "",
});

beforeEach(() => {
  localStorage.clear();
  setActivePinia(createPinia());
  useAuthStore().$patch({ user: { id: "u1", role: "admin" } as never });
});

describe("useSearchRecents", () => {
  it("@NEO-309 AC3 newest first, one entry per name, at most 3 unpinned", () => {
    const r = useSearchRecents();
    for (const n of [1, 2, 3, 4]) r.add(entry(n));
    expect(r.recents.value.map((e) => e.id)).toEqual(["4", "3", "2"]);
    r.add(entry(9, "patient 3"));
    expect(r.recents.value.map((e) => e.label)).toEqual(["patient 3", "Patient 4", "Patient 2"]);
    expect(r.recents.value).toHaveLength(MAX_RECENTS);
  });

  it("@NEO-309 AC3 survives a reload on this device, per user", () => {
    useSearchRecents().add(entry(1));
    expect(useSearchRecents().recents.value).toHaveLength(1);
    useAuthStore().$patch({ user: { id: "u2", role: "admin" } as never });
    expect(useSearchRecents().recents.value).toHaveLength(0);
  });

  it("@NEO-309 AC3 Clear empties the list and the storage", () => {
    const r = useSearchRecents();
    r.add(entry(1));
    r.clear();
    expect(r.recents.value).toEqual([]);
    expect(localStorage.getItem("neo.searchRecents.u1")).toBeNull();
  });

  it("@NEO-309 AC3 logout wipes the stored names", async () => {
    const r = useSearchRecents();
    r.add(entry(1));
    expect(localStorage.getItem("neo.searchRecents.u1")).not.toBeNull();
    useAuthStore().$patch({ user: null as never });
    await nextTick();
    expect(localStorage.getItem("neo.searchRecents.u1")).toBeNull();
    expect(r.recents.value).toEqual([]);
  });

  it("@NEO-309 AC4 one pinned entry stays on top and survives new recents", () => {
    const r = useSearchRecents();
    for (const n of [1, 2, 3]) r.add(entry(n));
    r.togglePin("patient-1");
    r.add(entry(4));
    r.add(entry(5));
    expect(r.recents.value.map((e) => e.id)).toEqual(["1", "5", "4", "3"]);
    expect(r.recents.value[0]?.pinned).toBe(true);
    r.togglePin("patient-5");
    expect(r.recents.value.filter((e) => e.pinned).map((e) => e.id)).toEqual(["5"]);
    r.togglePin("patient-5");
    expect(r.recents.value.some((e) => e.pinned)).toBe(false);
  });
});
