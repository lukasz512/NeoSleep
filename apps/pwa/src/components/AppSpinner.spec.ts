import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import AppSpinner from "./AppSpinner.vue";

describe("AppSpinner", () => {
  it("@CORE-545 AC1 draws the two-arc ring at the requested size", () => {
    const w = mount(AppSpinner, { props: { size: 48, width: 4 } });
    expect(w.attributes("role")).toBe("progressbar");
    expect(w.attributes("style")).toContain("width: 48px");
    expect(w.findAll("circle")).toHaveLength(2);
  });

  it("@CORE-545 AC1 takes a theme color, or the surrounding text color", () => {
    expect(mount(AppSpinner).classes()).toContain("text-primary");
    const inherit = mount(AppSpinner, { props: { color: "currentColor" } });
    expect(inherit.classes().some((c) => c.startsWith("text-"))).toBe(false);
  });
});
