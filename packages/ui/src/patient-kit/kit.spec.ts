import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import GlassCard from "./GlassCard.vue";
import PatientSky from "./PatientSky.vue";

describe("@CORE-771 AC1 PatientSky", () => {
  it("lights exactly the layer of the current part of the day", () => {
    const w = mount(PatientSky, { props: { part: "night" } });
    const on = w.findAll(".pk-sky__layer--on").map((l) => l.attributes("data-layer"));
    expect(on).toEqual(["night"]);
    expect(w.attributes("data-part")).toBe("night");
  });
  it("is hidden from assistive tech", () => {
    expect(mount(PatientSky, { props: { part: "day" } }).attributes("aria-hidden")).toBe("true");
  });
});

describe("@CORE-771 AC2 GlassCard", () => {
  it("renders its slot, staggers by order and can skip the enter motion", () => {
    const a = mount(GlassCard, { props: { order: 3 }, slots: { default: "hi" } });
    expect(a.text()).toBe("hi");
    expect(a.attributes("style")).toContain("--o: 3");
    expect(a.classes()).toContain("pk-card--enter");
    expect(mount(GlassCard, { props: { enter: false } }).classes()).not.toContain("pk-card--enter");
  });
});
