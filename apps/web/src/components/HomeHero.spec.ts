import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import HomeHero from "./HomeHero.vue";

const i18n = createI18n({ legacy: false, locale: "en", messages: { en: {} }, missingWarn: false, fallbackWarn: false });
const mountHero = () => mount(HomeHero, { global: { plugins: [i18n] } });

describe("HomeHero", () => {
  it("@CORE-616 AC1 shows copy, CTAs and the night photo in the arch", () => {
    const w = mountHero();
    expect(w.find(".home-hero__title").exists()).toBe(true);
    expect(w.findAll(".home-hero__ctas--intro .home-btn")).toHaveLength(2);
    expect(w.find(".home-hero__arch .home-hero__photo--night").attributes("src")).toContain("hero.jpeg");
  });

  it("@CORE-616 AC2 layers the morning photo over the night photo for the sweep", () => {
    const w = mountHero();
    expect(w.find(".home-hero__arch .home-hero__photo--day").attributes("src")).toContain("hero2.jpg");
  });

  it("@CORE-616 AC3 has a glass card with the primary CTA", () => {
    const w = mountHero();
    expect(w.find(".home-hero__glass .home-btn--primary").exists()).toBe(true);
  });

  it("@CORE-616 AC4 is static under reduced motion", async () => {
    window.matchMedia = ((q: string) => ({ matches: q.includes("reduce"), media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
    const w = mountHero();
    await w.vm.$nextTick();
    expect(w.classes()).toContain("home-hero--static");
  });
});
