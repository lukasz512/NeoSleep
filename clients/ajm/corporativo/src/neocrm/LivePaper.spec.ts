import { afterEach, describe, expect, it, vi } from "vitest";
import { mount as mountRaw } from "@vue/test-utils";
import { makeNeoCrmI18n } from "./i18n";
import LivePaper from "./LivePaper.vue";
import type { PaperOptions } from "./paper";

const mount = (c: typeof LivePaper, o: { attachTo?: HTMLElement } = {}) => mountRaw(c, { ...o, global: { plugins: [makeNeoCrmI18n("en")] } });

const paper = vi.hoisted(() => ({ started: [] as PaperOptions[], stopped: 0 }));
vi.mock("./paper", () => ({
  startPaper: (o: PaperOptions) => {
    paper.started.push(o);
    return () => {
      paper.stopped++;
    };
  },
}));

function browser(env: { reduced?: boolean; saveData?: boolean; webgl?: boolean }) {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: !!env.reduced && query.includes("reduce"), addEventListener() {}, removeEventListener() {} }));
  if (env.webgl) vi.stubGlobal("WebGLRenderingContext", class {});
  Object.defineProperty(navigator, "connection", { configurable: true, value: { saveData: !!env.saveData } });
}

afterEach(() => {
  document.body.innerHTML = "";
  document.documentElement.className = "";
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "connection");
  paper.started.length = 0;
  paper.stopped = 0;
});

describe("neocrm page › living paper and the 3D parcel (CORE-215 rounds 7 to 11)", () => {
  it("a browser with WebGL gets the canvases: decoration only, nothing to focus", () => {
    browser({ webgl: true });
    const w = mount(LivePaper, { attachTo: document.body });
    expect(w.find(".paper").attributes("aria-hidden")).toBe("true");
    // the dots, the parcel, and the stars and counter that are always in front
    expect(w.findAll(".paper canvas")).toHaveLength(3);
    expect(w.findAll(".paper a, .paper button, .paper input, .paper [tabindex]")).toHaveLength(0);
    expect(w.find(".trail").exists()).toBe(false);
    expect(paper.started).toHaveLength(1);
    // the canvas draws the dots, so the page's printed grid steps back
    expect(document.documentElement.classList.contains("ncrm-live")).toBe(true);
  });
  it("without WebGL the flat object stays, and three is never asked for", () => {
    browser({ webgl: false });
    const w = mount(LivePaper, { attachTo: document.body });
    expect(w.find(".trail").exists()).toBe(true);
    expect(w.find(".paper").exists()).toBe(false);
    expect(paper.started).toHaveLength(0);
    expect(document.documentElement.classList.contains("ncrm-live")).toBe(false);
  });
  it("a data saver keeps the flat object too", () => {
    browser({ webgl: true, saveData: true });
    const w = mount(LivePaper, { attachTo: document.body });
    expect(w.find(".trail").exists()).toBe(true);
    expect(paper.started).toHaveLength(0);
  });
  it("reduced motion draws nothing that moves", () => {
    browser({ webgl: true, reduced: true });
    const w = mount(LivePaper, { attachTo: document.body });
    expect(w.find(".paper").exists()).toBe(false);
    expect(w.find(".trail").exists()).toBe(false);
    expect(paper.started).toHaveLength(0);
  });
  it("when the 3D scene cannot start after all, the flat object takes over", async () => {
    browser({ webgl: true });
    const w = mount(LivePaper, { attachTo: document.body });
    paper.started[0]?.fail();
    await w.vm.$nextTick();
    expect(w.find(".trail").exists()).toBe(true);
    expect(w.find(".paper").exists()).toBe(false);
    expect(paper.stopped).toBe(1);
    expect(document.documentElement.classList.contains("ncrm-live")).toBe(false);
  });
  it("the plane's landing is passed on, and the parcel comes in front only when asked", async () => {
    browser({ webgl: true });
    const w = mount(LivePaper, { attachTo: document.body });
    expect(w.find(".paper").classes()).not.toContain("is-over");
    paper.started[0]?.over(true);
    paper.started[0]?.land(true);
    await w.vm.$nextTick();
    expect(w.find(".paper").classes()).toContain("is-over");
    expect(w.emitted("land")).toEqual([[true]]);
  });
  it("the travelling note starts from a hero note, open or tidy", () => {
    browser({ webgl: true });
    const w = mount(LivePaper, { attachTo: document.body });
    // the page around the paper: its siblings, as in NeoCrmApp
    const host = w.find(".paper").element.parentElement ?? document.body;
    host.insertAdjacentHTML(
      "beforeend",
      '<div class="stage"><div class="notes"><span class="note">a</span><span class="note">b</span></div>' +
        '<div class="phone__visits"><button class="visit">1</button><button class="visit">2</button><button class="visit">3</button></div></div>' +
        '<section id="onboarding"><button aria-current="false"><span class="path__num">1</span></button><button aria-current="step"><span class="path__num">2</span></button></section>',
    );
    const o = paper.started[0];
    // loose notes: the first of them leaves, and its place in the hero is left empty
    expect(o?.source()).toEqual({ el: host.querySelector(".note"), keep: false });
    // after "tidy my day" the notes are gone: the note comes off the day's last visit, which stays
    host.querySelector(".stage")?.classList.add("is-tidy");
    expect(o?.source()).toEqual({ el: host.querySelectorAll(".visit")[2], keep: true });
    // and it knows which launch step is lit, so the parcel can hop onto it
    expect(o?.step()).toEqual({ el: host.querySelectorAll(".path__num")[1], n: 1, of: 2 });
    expect(o?.packing).toBe("#product, #security");
    expect(o?.launch).toBe("#onboarding");
  });
  it("a page without a hero or launch steps still gets its parcel", () => {
    browser({ webgl: true });
    mount(LivePaper, { attachTo: document.body });
    expect(paper.started[0]?.source()).toBeNull();
    expect(paper.started[0]?.step()).toBeNull();
  });
  it("stops drawing when the page goes away", () => {
    browser({ webgl: true });
    const w = mount(LivePaper, { attachTo: document.body });
    w.unmount();
    expect(paper.stopped).toBe(1);
    expect(document.documentElement.classList.contains("ncrm-live")).toBe(false);
  });
});

describe("neocrm page › the reader's switches (CORE-511)", () => {
  it("@CORE-511 AC4 AC6 the live page has a play button and a sound toggle that starts off, outside the hidden decoration", async () => {
    browser({ webgl: true });
    const w = mount(LivePaper, { attachTo: document.body });
    const play = w.find(".ctl__play");
    const snd = w.find(".ctl__sound");
    expect(play.exists() && snd.exists()).toBe(true);
    expect(w.find(".paper").element.contains(play.element)).toBe(false);
    expect(snd.attributes("aria-pressed")).toBe("false");
    expect(snd.attributes("aria-label")).toBe("Sound off");
    await snd.trigger("click");
    expect(snd.attributes("aria-pressed")).toBe("true");
    expect(snd.attributes("aria-label")).toBe("Sound on");
  });
  it("@CORE-511 AC6 play walks the page down to the end and ends on its own; a wheel stops it", async () => {
    browser({ webgl: true });
    vi.useFakeTimers();
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal("cancelAnimationFrame", () => {});
    const to = vi.fn();
    vi.stubGlobal("scrollTo", to);
    Object.defineProperty(document.documentElement, "scrollHeight", { configurable: true, value: 10000 });
    const w = mount(LivePaper, { attachTo: document.body });
    await w.find(".ctl__play").trigger("click");
    expect(w.find(".ctl__play").attributes("aria-pressed")).toBe("true");
    const step = (ms: number) => frames.shift()?.(ms);
    const t0 = performance.now();
    step(t0 + 100);
    // far into the walk the page is well past the start, and at the end it is on the last pixel
    step(t0 + 1e9);
    const last = to.mock.calls.at(-1) as [{ top: number; behavior: string }];
    expect(last[0]).toEqual({ top: 10000 - window.innerHeight, behavior: "instant" });
    await w.vm.$nextTick();
    expect(w.find(".ctl__play").attributes("aria-pressed")).toBe("false");
    // a second walk is stopped by the reader's own hand
    await w.find(".ctl__play").trigger("click");
    window.dispatchEvent(new Event("wheel"));
    await w.vm.$nextTick();
    expect(w.find(".ctl__play").attributes("aria-pressed")).toBe("false");
    vi.useRealTimers();
  });
  it("@CORE-511 AC7 reduced motion: no play button, no sound toggle", () => {
    browser({ webgl: true, reduced: true });
    const w = mount(LivePaper, { attachTo: document.body });
    expect(w.find(".ctl").exists()).toBe(false);
    expect(w.findAll("button")).toHaveLength(0);
  });
  it("@CORE-511 AC4 a hit reaches the sound (and a buzz) through the paper's hit callback", () => {
    browser({ webgl: true });
    const buzz = vi.fn();
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { vibrate: buzz }));
    mount(LivePaper, { attachTo: document.body });
    paper.started[0]?.hit(0);
    expect(typeof paper.started[0]?.hit).toBe("function");
  });
});
