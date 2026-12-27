import { describe, it, expect } from "vitest";
import type { RouteLocationNormalized } from "vue-router";
import { pageScrollBehavior } from "./scrollBehavior";

const r = (path: string) => ({ path }) as RouteLocationNormalized;

describe("pageScrollBehavior", () => {
  it("@CORE-675 AC2 restores the saved position on back/forward", () => {
    expect(pageScrollBehavior(r("/a"), r("/b"), { left: 0, top: 320 })).toEqual({ left: 0, top: 320 });
  });
  it("@CORE-675 AC2 starts a new page at the top", () => {
    expect(pageScrollBehavior(r("/a"), r("/b"), null)).toEqual({ top: 0 });
  });
  it("@CORE-675 AC2 keeps the position on a query-only change", () => {
    expect(pageScrollBehavior(r("/a"), r("/a"), null)).toBe(false);
  });
});
