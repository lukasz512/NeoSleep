import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { mount } from "@vue/test-utils";
import NeoCrmApp from "./NeoCrmApp.vue";
import { makeNeoCrmI18n } from "./i18n";
import { canShowOffice } from "./factorySupport";
import en from "./locales/en.json";
import es from "./locales/es.json";

const read = (f: string) => readFileSync(join(__dirname, f), "utf8");

afterEach(() => {
  document.body.innerHTML = "";
});

describe("neocrm 3D office (CORE-535)", () => {
  it("@CORE-535 AC1 scrolling section 04 drives the box in through one door and out through the other", () => {
    const office = read("office3d.ts");
    expect(office).toMatch(/left door|-5\.3/);
    expect(office).toMatch(/5\.3/);
    // the office timeline is a pure function of the scroll fraction the component passes in
    const comp = read("FactoryOffice.vue");
    expect(comp).toContain("progress()");
    expect(comp).toContain("p: progress()");
    expect(comp).toContain("hideBox");
    // the page's own parcel hands over to the office box while the office covers the window
    expect(read("paper.ts")).toContain("o.office");
    expect(read("factoryLink.ts")).toContain("[data-factory]");
  });
  it("@CORE-535 AC2 the office fills most of the window and is full width", () => {
    const comp = read("FactoryOffice.vue");
    expect(comp).toMatch(/height: 100svh/);
    expect(comp).toMatch(/width: 100vw/);
    expect(comp).toMatch(/height: 5\d0svh/);
    expect(read("NeoCrmApp.vue")).toContain(".sec--factory");
  });
  it("@CORE-535 AC3 without WebGL (or with reduced motion) the still layers diagram stays", () => {
    expect(canShowOffice()).toBe(false);
    const w = mount(NeoCrmApp, { props: { locale: "es", search: "" }, global: { plugins: [makeNeoCrmI18n("es")] }, attachTo: document.body });
    expect(w.find("[data-factory]").exists()).toBe(false);
    expect(w.findAll("#security .layer__label")).toHaveLength(3);
  });
  it("@CORE-535 AC3 every office text exists in both languages", () => {
    const keys = (o: unknown, p = ""): string[] =>
      typeof o === "object" && o !== null ? Object.entries(o).flatMap(([k, v]) => keys(v, `${p}${k}.`)) : [p];
    expect(keys(es.visuals.security.office)).toEqual(keys(en.visuals.security.office));
  });
  it("@CORE-535 AC4 the story runs sealed, then the kick, then the factory, and only then the stamp", () => {
    // the factory no longer ends with a blow, the stamp has its own clock that starts once the box is back
    expect(read("office3d.ts")).not.toContain("POW");
    const paper = read("paper.ts");
    expect(paper).toMatch(/stampOn = finished \|\| \(link\?\.target \? link\.leave > 0\.3/);
    expect(paper).toContain("stamp: stampT");
    expect(read("parcel3d.ts")).toContain("p.stamp ?? 0");
  });
});

describe("@CORE-535 AC5 brand dots re-theme the page", () => {
  it("@CORE-535 AC5 each brand is a coloured dot and picking one sets the page's brand tokens", () => {
    const css = read("neocrm.css");
    const studio = read("BrandStudio.vue");
    const app = read("NeoCrmApp.vue");
    expect(studio).toContain('class="swatch"');
    expect(studio).not.toContain('class="seg__btn" :data-brand');
    expect(css).toContain('[data-ncrm-brand="1"]');
    expect(css).toContain('[data-ncrm-brand="2"]');
    expect(css).toContain('[data-theme="dark"][data-ncrm-brand="2"]');
    expect(app).toContain("dataset.ncrmBrand");
  });
});

describe("@CORE-535 AC6 the parcel walks through the brand shop", () => {
  it("@CORE-535 AC6 it enters by the right edge, leaves by the left one, and the controls sit under the shop", () => {
    const studio = read("brand3d.ts");
    const vue = read("BrandStudio.vue");
    const paper = read("paper.ts");
    expect(studio).toContain("KX - 2 * KX * e");
    expect(paper).toContain("sl.exitAt");
    expect(paper).toContain("sl.enterAt");
    expect(vue.indexOf('class="bs__controls"')).toBeGreaterThan(vue.indexOf('class="bs__stage"'));
    expect(vue).not.toContain("bs__bar--brand");
  });
});
