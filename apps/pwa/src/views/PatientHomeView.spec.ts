import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { createRouter, createMemoryHistory } from "vue-router";
import PatientHomeView from "./PatientHomeView.vue";

const nights = vi.hoisted(() => ({ items: [] as { date: string; calm_pct: number }[] }));

vi.mock("../patient/api", () => ({
  dateLocale: (l: string) => l,
  fetchMe: () => Promise.resolve({ id: "1", first_name: "Ana" }),
  fetchAppointments: () => Promise.resolve([]),
  fetchTasks: () => Promise.resolve({ items: [{ key: "a", label: "A", kind: "form" }] }),
  fetchNights: () => Promise.resolve({ items: nights.items }),
}));
vi.mock("../patient/session", () => ({ usePatientSession: () => ({ signOut: vi.fn() }) }));
vi.mock("@api", () => ({ reportCaught: vi.fn() }));

const messages = {
  en: {
    "patientHome.greetingMorning": "Good morning, {name}",
    "patientHome.greetingAfternoon": "Good afternoon, {name}",
    "patientHome.greetingEvening": "Good evening, {name}",
    "patientHome.greetingNoName": "Hello",
    "patientHome.calmLabel": "calm night",
    "patientHome.beforeDevice": "Before: {pct}%",
    "patientHome.moodTitle": "Mood",
    "patientHome.mood.good": "Good",
    "patientHome.mood.ok": "Okay",
    "patientHome.mood.tired": "Tired",
    "patientHome.yourNight": "Your night",
    "patientHome.record": "Record",
    "patientHome.nextVisit": "Next",
    "patientHome.noVisit": "None",
    "patientHome.askVisit": "Ask",
    "patientHome.forms": "Forms",
    "patientHome.formsProgress": "{done} of {total}",
    "patientHome.askAssistant": "Ask",
    "patientHome.path": "Path",
    "patientHome.jawPain": "Jaw",
    "patientHome.signOut": "Out",
    "patientHome.gaugesTitle": "Your week",
    "patientHome.gauge.calm": "Calm",
    "patientHome.gauge.usage": "Use",
    "patientHome.gauge.jaw": "Jaw",
    "patientHome.gauge.energy": "Energy",
    "patientHome.moreQuestions": "2 more questions",
    "patientHome.stageOf": "Stage {n} of {total}",
    "patientDemo.chip": "Sample",
  },
};

async function mountHome() {
  const i18n = createI18n({ legacy: false, locale: "en", messages });
  const stub = { template: "<i/>" };
  const router = createRouter({ history: createMemoryHistory(), routes: ["/p", "/p/noche", "/p/pregunta", "/p/camino", "/p/dolor", "/p/mas", "/p/cita"].map((path) => ({ path, component: stub })) });
  const w = mount(PatientHomeView, { global: { plugins: [i18n, router], stubs: { AppLoadingState: true, AppButton: true } } });
  await flushPromises();
  return w;
}

describe("PatientHomeView", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    nights.items = [];
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("@CORE-771 AC10 greets by time of day", async () => {
    vi.setSystemTime(new Date(2026, 11, 29, 8));
    expect((await mountHome()).get('[data-testid="patient-greeting"]').text()).toBe("Good morning, Ana");
    vi.setSystemTime(new Date(2026, 11, 29, 14));
    expect((await mountHome()).get('[data-testid="patient-greeting"]').text()).toBe("Good afternoon, Ana");
    vi.setSystemTime(new Date(2026, 11, 29, 22));
    expect((await mountHome()).get('[data-testid="patient-greeting"]').text()).toBe("Good evening, Ana");
  });

  it("@CORE-771 AC10 gauge shows the latest calm %", async () => {
    nights.items = [{ date: "2026-12-28", calm_pct: 82 }, { date: "2026-12-27", calm_pct: 60 }];
    const w = await mountHome();
    expect(w.get('[data-testid="patient-calm-pct"]').text()).toContain("82");
    expect(w.find('[data-testid="patient-calm-demo"]').exists()).toBe(false);
  });

  it("@CORE-771 AC10 mood chip toggles", async () => {
    const w = await mountHome();
    const chip = w.get('[data-testid="patient-mood-good"]');
    expect(chip.attributes("aria-pressed")).toBe("false");
    await chip.trigger("click");
    expect(chip.attributes("aria-pressed")).toBe("true");
    await chip.trigger("click");
    expect(chip.attributes("aria-pressed")).toBe("false");
  });

  it("@CORE-771 AC10 links to the other screens and marks sample parts", async () => {
    const w = await mountHome();
    const href = (id: string) => w.get(`[data-testid="${id}"]`).attributes("href");
    expect(href("patient-link-noche")).toBe("/p/noche");
    expect(href("patient-link-pregunta")).toBe("/p/pregunta");
    expect(href("patient-link-camino")).toBe("/p/camino");
    expect(href("patient-link-dolor")).toBe("/p/dolor");
    expect(w.findAll('[data-testid="patient-demo-chip"]').length).toBeGreaterThanOrEqual(3);
    expect(w.get('[data-testid="patient-before"]').text()).toContain("48");
  });

  it("@CORE-771 AC10 shows four gauges, final values at once with reduced motion", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    nights.items = [{ date: "2026-12-28", calm_pct: 82 }];
    const w = await mountHome();
    expect(w.findAll('[data-testid^="patient-gauge-"]:not([data-testid$="-val"])').length).toBe(4);
    expect(w.get('[data-testid="patient-gauge-calm-val"]').text()).toBe("82");
    expect(w.get('[data-testid="patient-gauge-usage-val"]').text()).toBe("6/7");
    expect(w.get('[data-testid="patient-calm-pct"]').text()).toContain("82");
    vi.unstubAllGlobals();
  });

  it("@CORE-771 AC10 count-up reaches the calm value when motion is allowed", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    nights.items = [{ date: "2026-12-28", calm_pct: 82 }];
    // Drive the animation frames by hand: a real clock makes this test depend on CI speed.
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    const w = await mountHome();
    expect(Number(w.get('[data-testid="patient-gauge-calm-val"]').text())).toBeLessThanOrEqual(82);
    for (let i = 0; i < 20 && frames.length; i++) frames.splice(0).forEach((cb) => cb(performance.now() + 10_000));
    await w.vm.$nextTick();
    expect(w.get('[data-testid="patient-gauge-calm-val"]').text()).toBe("82");
    vi.unstubAllGlobals();
  });

  it("@CORE-771 AC10 mood choice reveals the 2 more questions button", async () => {
    const w = await mountHome();
    expect(w.find('[data-testid="patient-mood-more"]').exists()).toBe(false);
    await w.get('[data-testid="patient-mood-tired"]').trigger("click");
    expect(w.get('[data-testid="patient-mood-more"]').attributes("href")).toBe("/p/pregunta");
  });

  it("@CORE-771 AC10 stage card links to the path", async () => {
    const w = await mountHome();
    expect(w.get('[data-testid="patient-stage-card"]').attributes("href")).toBe("/p/camino");
    expect(w.get('[data-testid="patient-stage-card"]').text()).toContain("Stage 4 of 5");
  });
});
