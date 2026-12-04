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

  it("@NEO-263 AC2 keeps all three roadmap tiles and hides only the undated label", () => {
    const wrapper = mountView();
    expect(wrapper.findAll(".julio-phase")).toHaveLength(3);
    expect(wrapper.findAll(".julio-phase__chip")).toHaveLength(1);
    expect(wrapper.find(".julio-phase__chip").text()).toContain("2027");
    expect(wrapper.find(".julio-phases").text()).not.toMatch(/Sin fecha|No date/);
    expect(julioContent.es.roadmap.phases).toHaveLength(3);
    expect(julioContent.en.roadmap.phases).toHaveLength(3);
  });

  it("@NEO-263 AC7 gives the notifications module an overview image", () => {
    const wrapper = mountView();
    for (const lang of ["es", "en"] as const) {
      const m = julioContent[lang].modules.list.find((x) => /Notificaciones|Notifications/.test(x.name));
      expect(m?.image).toBe("m-notifications");
    }
    expect(wrapper.find("img[src='/images/julio/m-notifications.jpg']").exists()).toBe(true);
  });

  it("@NEO-263 AC8 shows a blueprint and screens for the patient app", () => {
    const wrapper = mountView();
    for (const lang of ["es", "en"] as const) {
      const m = julioContent[lang].modules.list.find((x) => /App del paciente|Patient app/.test(x.name));
      expect(m?.image).toBe("bp-app.svg");
      expect(m?.bullets?.length).toBeGreaterThanOrEqual(3);
    }
    expect(wrapper.find("img[src='/images/julio/bp-app.svg']").exists()).toBe(true);
  });

  it("@NEO-263 AC9 gives every tenancy item a graphic in split rows", () => {
    const wrapper = mountView();
    const es = julioContent.es.tenancy.items;
    expect(julioContent.en.tenancy.items).toHaveLength(es.length);
    for (const it of es) expect(it.image).toBeTruthy();
    expect(wrapper.findAll(".julio-split__img")).toHaveLength(es.length);
    expect(wrapper.findAll(".julio-split--flip").length).toBeGreaterThan(0);
  });

  it("@NEO-263 AC10 shows billing as a connected numbered flow", () => {
    const wrapper = mountView();
    const steps = wrapper.findAll(".julio-flow__step");
    expect(steps).toHaveLength(julioContent.es.billing.items.length);
    expect(wrapper.find(".julio-flow__num").text()).toBe("1");
  });

  it("@NEO-263 AC11 shows compliance as a now / next track", () => {
    const wrapper = mountView();
    const c = julioContent.es.compliance;
    expect(wrapper.findAll(".julio-track__now li")).toHaveLength(c.now.length);
    expect(wrapper.findAll(".julio-track__next li")).toHaveLength(c.next.length);
  });

  it("@NEO-263 AC12 @NEO-263 AC18 shows the next steps as graphic numbered cards", () => {
    const wrapper = mountView();
    expect(wrapper.findAll(".julio-stepper__step")).toHaveLength(julioContent.es.next.items.length);
    expect(wrapper.findAll(".julio-stepper__img")).toHaveLength(julioContent.es.next.items.length);
    for (const lang of ["es", "en"] as const) {
      for (const i of julioContent[lang].next.items) {
        expect(i.text.length, i.name).toBeGreaterThan(40);
        expect(i.image?.endsWith(".svg"), i.name).toBe(true);
      }
    }
  });


  it("@NEO-263 AC13 hides every repository file path from the page", () => {
    const wrapper = mountView();
    expect(wrapper.find(".julio-evidence").exists()).toBe(false);
    expect(wrapper.text()).not.toMatch(/apps\/|docs\/ADR|\.github\//);
    expect(wrapper.find(".julio-dpa").exists()).toBe(true);
    for (const lang of ["es", "en"] as const) {
      expect(julioContent[lang].security.lead).not.toMatch(/fichero|repositorio|repository|file/i);
    }
  });

  it("@NEO-263 AC14 lists training and resources first, then the doctor portal, every module with an image", () => {
    for (const lang of ["es", "en"] as const) {
      const list = julioContent[lang].modules.list;
      expect(list[0]?.name).toMatch(/Formación y recursos|Training and resources/);
      expect(list.some((m) => /stock/i.test(m.name))).toBe(false);
      expect(list[1]?.name).toMatch(/Portal del m|Doctor portal/);
      for (const m of list) expect(m.image, m.name).toBeTruthy();
      const statuses = list.map((m) => m.status);
      expect(statuses.indexOf("build")).toBeGreaterThan(statuses.lastIndexOf("live"));
    }
  });

  it("@NEO-263 AC15 plans certificates and ISO only as a 2027 goal", () => {
    for (const lang of ["es", "en"] as const) {
      const list = julioContent[lang].modules.list;
      const cert = list.find((m) => /Certificad|Certificate/i.test(m.name));
      const iso = list.find((m) => /ISO/.test(m.name));
      expect(cert?.status).toBe("plan");
      expect(iso?.status).toBe("plan");
      expect(iso?.text).toContain("2027");
    }
  });

  it("@NEO-263 AC16 animates every module, security and tenancy graphic", () => {
    const files = import.meta.glob<string>("../../public/images/julio/*.svg", {
      query: "?raw",
      import: "default",
      eager: true,
    });
    const read = (k: string): string => files[`../../public/images/julio/${k}`] ?? "";
    const keys = new Set<string>();
    for (const lang of ["es", "en"] as const) {
      const c = julioContent[lang];
      for (const m of c.modules.list) if (m.image?.endsWith(".svg")) keys.add(m.image);
      for (const i of [...c.security.items, ...c.tenancy.items, ...c.next.items]) {
        expect(i.image?.endsWith(".svg"), i.name).toBe(true);
        keys.add(i.image as string);
      }
    }
    expect(keys.size).toBeGreaterThan(10);
    for (const k of keys) expect(read(k), k).toContain("<animate");
    expect(read("sec-backup.svg")).toContain("09:00 UTC");
  });

  it("@NEO-263 AC17 reveals sections on scroll and shows them at once when motion is reduced", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} }));
    let wrapper: ReturnType<typeof mountView>;
    try {
      wrapper = mountView();
    } finally {
      vi.unstubAllGlobals();
    }
    const reveals = wrapper.findAll(".julio-reveal");
    expect(reveals.length).toBeGreaterThan(5);
    for (const r of reveals) expect(r.classes()).toContain("is-visible");
  });

  it("@NEO-263 AC1 hides the work board module in both languages", () => {
    for (const lang of ["es", "en"] as const) {
      const names = julioContent[lang].modules.list.map((m) => m.name).join("|");
      expect(names).not.toMatch(/Tablero|Work board/);
    }
  });

  it("@NEO-263 AC3 marks training and resources and the doctor portal live", () => {
    for (const lang of ["es", "en"] as const) {
      const list = julioContent[lang].modules.list;
      const stock = list.find((m) => /Formación y recursos|Training and resources/.test(m.name));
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
