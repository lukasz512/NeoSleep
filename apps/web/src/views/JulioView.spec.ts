import { describe, it, expect, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { julioContent } from "../config/julioContent";
import { julioHeroLabels } from "../config/julioHeroLabels";
import JulioView from "./JulioView.vue";

/**
 * NEO-267 — private proposal page at /julio.
 *   - renders from one content source and follows the site header's language,
 *   - never mentions the product it must not mention,
 *   - claims no certification it does not hold,
 *   - keeps working when WebGL is unavailable (jsdom has none).
 */

vi.mock("@unhead/vue", () => ({ useHead: () => undefined }));

const siteLocale = vi.hoisted(() => ({ value: "mx" as string }));
vi.mock("../composables/useWebsiteLocale", async () => {
  const { ref: r } = await import("vue");
  const locale = r(siteLocale.value);
  return { useWebsiteLocale: () => ({ locale, setLocale: (l: string) => (locale.value = l) }) };
});

function mountView() {
  return mount(JulioView, { attachTo: document.body });
}

describe("JulioView", () => {
  it("renders the Spanish proposal for the MX site locale", () => {
    const wrapper = mountView();
    expect(wrapper.find("h1").text()).toBe(julioContent.es.h1);
  });

  it("has no page-level language buttons; the site header owns the language", async () => {
    const wrapper = mountView();
    expect(wrapper.find(".julio-lang").exists()).toBe(false);
    const { useWebsiteLocale } = await import("../composables/useWebsiteLocale");
    useWebsiteLocale().setLocale("en");
    await wrapper.vm.$nextTick();
    expect(wrapper.find("h1").text()).toBe(julioContent.en.h1);
    useWebsiteLocale().setLocale("mx");
  });

  it("@NEO-263 AC2 shows only the dated roadmap tile", () => {
    const wrapper = mountView();
    const tiles = wrapper.findAll(".julio-phase");
    expect(tiles).toHaveLength(1);
    expect(tiles[0]!.classes()).not.toContain("julio-phase--later");
    expect(wrapper.find(".julio-phases").text()).toContain("2027");
    expect(julioContent.es.roadmap.phases).toHaveLength(1);
    expect(julioContent.en.roadmap.phases).toHaveLength(1);
  });

  it("@NEO-263 AC1 hides the work board module in both languages", () => {
    for (const lang of ["es", "en"] as const) {
      const names = julioContent[lang].modules.list.map((m) => m.name).join("|");
      expect(names).not.toMatch(/Tablero|Work board/);
    }
  });

  it("@NEO-263 AC3 marks resources/stock and the doctor portal live", () => {
    for (const lang of ["es", "en"] as const) {
      const list = julioContent[lang].modules.list;
      const stock = list.find((m) => /stock/i.test(m.name));
      const portal = list.find((m) => /Portal del m|Doctor portal/.test(m.name));
      expect(stock?.status).toBe("live");
      expect(portal?.status).toBe("live");
    }
  });

  it("@NEO-263 AC4 shows a real calendar screenshot", () => {
    const wrapper = mountView();
    const cal = julioContent.es.modules.list.find((m) => /^Citas/.test(m.name));
    expect(cal?.image).toBe("m-calendar");
    expect(wrapper.find("img[src='/images/julio/m-calendar.jpg']").exists()).toBe(true);
  });

  it("@NEO-263 AC5 renders every module slide wide", () => {
    const wrapper = mountView();
    const slides = wrapper.findAll(".julio-slide");
    expect(slides.length).toBeGreaterThan(0);
    for (const s of slides) expect(s.classes()).toContain("julio-slide--wide");
  });

  it("@NEO-263 AC6 gives every security control an image in a graphic grid", () => {
    const wrapper = mountView();
    const es = julioContent.es.security.items;
    expect(julioContent.en.security.items).toHaveLength(es.length);
    for (const it of es) expect(it.image).toBeTruthy();
    expect(wrapper.findAll(".julio-security .julio-security__img")).toHaveLength(es.length);
  });

  it("shows every module in one slider and filters them by status", async () => {
    const wrapper = mountView();
    const all = julioContent.es.modules.list;
    expect(wrapper.find(".julio-showcase").exists()).toBe(false);
    expect(wrapper.findAll(".julio-slide")).toHaveLength(all.length);
    const withBullets = all.filter((m) => m.bullets?.length).length;
    expect(wrapper.findAll(".julio-slide .julio-list")).toHaveLength(withBullets);
    const withImage = all.filter((m) => m.image).length;
    expect(wrapper.findAll(".julio-slide__img")).toHaveLength(withImage);
    const tabs = wrapper.findAll(".julio-tab");
    expect(tabs).toHaveLength(4);
    await tabs[1]!.trigger("click");
    const live = all.filter((m) => m.status === "live").length;
    expect(wrapper.findAll(".julio-slide")).toHaveLength(live);
    expect(tabs[1]!.attributes("aria-selected")).toBe("true");
  });

  it("drops the illustrative caption under the order demo", () => {
    const wrapper = mountView();
    expect(wrapper.find(".julio-caption").exists()).toBe(false);
    expect(wrapper.text()).not.toContain("Ejemplo ilustrativo");
  });

  it("spells the brand NeoSleep and dates the build December 2026", () => {
    const blob = JSON.stringify(julioContent);
    expect(blob).not.toContain("neoSLEEP");
    expect(blob).not.toMatch(/Noviembre 2026|November 2026/);
    expect(blob).toContain("Diciembre 2026");
    expect(blob).toContain("December 2026");
  });

  it("falls back to the static image when WebGL is unavailable", () => {
    const wrapper = mountView();
    const img = wrapper.find("img[src='/images/julio/shot-order.jpg']");
    expect(img.exists()).toBe(true);
    // The image is decorative; the wrapper carries the accessible name.
    expect(wrapper.find("[role='img']").attributes("aria-label")).toBe(julioHeroLabels.es.alt);
  });

  it("never mentions the incumbent product, in either language", () => {
    const blob = JSON.stringify(julioContent).toLowerCase();
    expect(blob).not.toContain("apnea dock");
    expect(blob).not.toContain("apneadock");
  });

  it("claims no certificate it does not hold", () => {
    for (const lang of ["es", "en"] as const) {
      const c = julioContent[lang].compliance;
      const text = [...c.now, c.dpa].join(" ").toLowerCase();
      expect(text).not.toMatch(/(iso 27001|iso 27701).{0,20}(certificad|certified)/);
    }
  });

  it("keeps both languages the same shape", () => {
    expect(julioContent.en.roadmap.phases).toHaveLength(julioContent.es.roadmap.phases.length);
    expect(julioContent.en.modules.list).toHaveLength(julioContent.es.modules.list.length);
    expect(julioContent.en.order.steps).toHaveLength(julioContent.es.order.steps.length);
  });
});
