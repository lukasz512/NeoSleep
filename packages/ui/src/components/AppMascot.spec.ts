import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import AppMascot, { type MascotScene } from "./AppMascot.vue";
import source from "./AppMascot.vue?raw";

const SCENES: MascotScene[] = ["no-results", "empty", "free-day", "error", "offline", "loading", "not-found"];

describe("AppMascot", () => {
  it.each(SCENES)("@CORE-567 AC1 AC2 AC3 renders the round character in the %s scene", (scene) => {
    const w = mount(AppMascot, { props: { scene } });
    expect(w.find("svg").exists()).toBe(true);
    expect(w.find(".app-mascot__body").exists()).toBe(true);
    expect(w.classes()).toContain(`app-mascot--${scene}`);
  });

  it("@CORE-567 AC1 the no-results scene carries the magnifier and question marks", () => {
    const w = mount(AppMascot, { props: { scene: "no-results" } });
    expect(w.find(".app-mascot__magnifier").exists()).toBe(true);
    expect(w.findAll(".app-mascot__question")).toHaveLength(2);
  });

  it("@CORE-567 AC2 the empty scene waves and shows the plus badge", () => {
    const w = mount(AppMascot, { props: { scene: "empty" } });
    expect(w.find(".app-mascot__wave").exists()).toBe(true);
    expect(w.find(".app-mascot__badge").exists()).toBe(true);
  });

  it("@CORE-567 AC3 errors and offline are full colour, empty states are light", () => {
    expect(mount(AppMascot, { props: { scene: "error" } }).classes()).toContain("app-mascot--full");
    expect(mount(AppMascot, { props: { scene: "offline" } }).classes()).toContain("app-mascot--full");
    expect(mount(AppMascot, { props: { scene: "empty" } }).classes()).toContain("app-mascot--light");
    expect(mount(AppMascot, { props: { scene: "error", tone: "light" } }).classes()).toContain("app-mascot--light");
  });

  it("@CORE-567 AC3 the offline scene shows the unplugged cable", () => {
    expect(mount(AppMascot, { props: { scene: "offline" } }).find(".app-mascot__plug").exists()).toBe(true);
  });

  it("@CORE-567 AC4 the character breathes and blinks, and reduced motion stops it", () => {
    expect(source).toMatch(/\.app-mascot__breath\s*{[^}]*animation:[^}]*app-mascot-breathe/);
    expect(source).toMatch(/app-mascot-blink/);
    expect(source).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*animation:\s*none/);
  });

  it("@CORE-567 AC5 colours come from theme variables only and the picture is hidden from screen readers", () => {
    const w = mount(AppMascot, { props: { scene: "empty" } });
    expect(w.attributes("aria-hidden")).toBe("true");
    expect(source).toContain("--v-theme-primary");
    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it("@CORE-567 AC6 big is the default size, mini is a variant", () => {
    expect(mount(AppMascot, { props: { scene: "empty" } }).classes()).toContain("app-mascot--big");
    expect(mount(AppMascot, { props: { scene: "empty", size: "mini" } }).classes()).toContain("app-mascot--mini");
  });
});
