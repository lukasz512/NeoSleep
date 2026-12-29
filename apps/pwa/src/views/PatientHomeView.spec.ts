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
  });
  afterEach(() => vi.useRealTimers());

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
});
