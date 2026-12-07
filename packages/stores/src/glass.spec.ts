import { describe, it, expect, beforeEach } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useGlassStore } from "./glass";

describe("glass transparency store", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.style.removeProperty("--glass-t");
    setActivePinia(createPinia());
  });

  it("@CORE-412 AC2 setting the slider writes --glass-t on the root and persists it", () => {
    const store = useGlassStore();
    store.setTransparency(80);
    expect(document.documentElement.style.getPropertyValue("--glass-t")).toBe("0.8");
    expect(localStorage.getItem("neosleep-glass-transparency")).toBe("80");
  });

  it("@CORE-412 AC2 restores the stored value after a reload", () => {
    localStorage.setItem("neosleep-glass-transparency", "30");
    const store = useGlassStore();
    expect(store.transparency).toBe(30);
    expect(document.documentElement.style.getPropertyValue("--glass-t")).toBe("0.3");
  });

  it("defaults to 60 and clamps out-of-range or junk values", () => {
    expect(useGlassStore().transparency).toBe(60);
    const store = useGlassStore();
    store.setTransparency(250);
    expect(store.transparency).toBe(100);
    store.setTransparency(-5);
    expect(store.transparency).toBe(0);
    localStorage.setItem("neosleep-glass-transparency", "abc");
    setActivePinia(createPinia());
    expect(useGlassStore().transparency).toBe(60);
  });
});
