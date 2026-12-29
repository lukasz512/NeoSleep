import { describe, it, expect, vi, afterEach } from "vitest";
import { mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { createRouter, createMemoryHistory } from "vue-router";
import PatientNightView from "./PatientNightView.vue";
import { createPinia } from "pinia";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";


function setup(query = "") {
  const i18n = createI18n({ legacy: false, locale: "en", flatJson: true, messages: { en: { ...EN, "patientDemo.chip": "Sample data" } } });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/p", component: { template: "<i/>" } },
      { path: "/p/noche", component: { template: "<i/>" } },
    ],
  });
  void router.push(`/p/noche${query}`);
  return router.isReady().then(() => ({ router, w: mount(PatientNightView, { global: { plugins: [i18n, router, createPinia(), createVuetify({ components })] } }) }));
}

const EN: Record<string, string> = {
  "patientNight.title": "Your night",
  "patientNight.recording": "Recording \u00b7 demo recorder",
  "patientNight.audioStays": "The full audio stays on your phone. Keep the screen on and the charger connected.",
  "patientNight.cancel": "Cancel",
  "patientNight.hold": "Hold: I woke up",
  "patientNight.holdAria": "Press and hold: I woke up",
  "patientNight.ringAria": "{pct}% of the night was calm",
  "patientNight.calmLabel": "calm",
  "patientNight.momentToMoment": "Moment to moment",
  "patientNight.tapBar": "Tap a bar",
  "patientNight.level.calm": "calm",
  "patientNight.level.soft": "soft sound",
  "patientNight.level.loud": "loud sound",
  "patientNight.listen": "Listen to moments of your night",
  "patientNight.noRealAudio": "Demo \u00b7 no real audio",
  "patientNight.moment.soft": "Soft sound",
  "patientNight.moment.loudest": "Loudest of the night",
  "patientNight.moment.calm": "Calm breathing",
  "patientNight.disclaimer": "This measures the sound of your night. It does not diagnose apnea: your sleep study does that.",
  "patientNight.recordAgain": "Record my night",
  "patientNight.viewsAria": "Choose a view",
  "patientNight.view.night": "Night",
  "patientNight.view.week": "Week",
  "patientNight.view.compare": "Before and now",
  "patientNight.nightAria": "Night of {date}",
  "patientNight.weekTitle": "Calm nights · last 7",
  "patientNight.weekBarAria": "{date}: {pct}% calm",
  "patientNight.weekDetail": "{date} · {pct}% calm",
  "patientNight.compareTitle": "Before the device and now",
  "patientNight.before": "Before",
  "patientNight.now": "Now",
  "patientNight.delta.loud": "Loud sound",
  "patientNight.delta.loudText": "2 h 10 → 29 min",
  "patientNight.delta.moments": "Loud moments",
  "patientNight.delta.momentsText": "13 → 5",
  "patientNight.delta.energy": "Energy in the day",
  "patientNight.delta.energyText": "2/5 → 4/5",
  "patientNight.apneaTitle": "Apnea · according to your sleep study",
  "patientNight.apneaUnit": "pauses per hour",
  "patientNight.apneaNote": "October, before the device. Your follow-up study shows the change."
};

describe("PatientNightView", () => {
  afterEach(() => vi.useRealTimers());

  it("@CORE-771 AC7 recorder starts the timer and stops it when the hold button is held", async () => {
    vi.useFakeTimers();
    const { w } = await setup();
    expect(w.get('[data-testid="patient-night-elapsed"]').text()).toBe("00:00:00");
    await vi.advanceTimersByTimeAsync(3000);
    expect(w.get('[data-testid="patient-night-elapsed"]').text()).toBe("00:00:03");
    await w.get('[data-testid="patient-night-hold"]').trigger("pointerdown");
    await vi.advanceTimersByTimeAsync(1300);
    expect(w.find('[data-testid="patient-night-detail"]').exists()).toBe(true);
    expect(w.find('[data-testid="patient-night-record"]').exists()).toBe(false);
  });

  it("@CORE-771 AC7 detail shows the ring, the timeline and the not-a-diagnosis disclaimer", async () => {
    const { w } = await setup("?view=detail");
    expect(w.find('[data-testid="patient-night-ring"]').exists()).toBe(true);
    expect(w.get('[data-testid="patient-night-calm"]').text()).toBe("82%");
    expect(w.findAll(".patient-night__block").length).toBeGreaterThan(20);
    expect(w.get('[data-testid="patient-night-disclaimer"]').text()).toContain("does not diagnose apnea");
    await w.findAll(".patient-night__block")[0].trigger("click");
    expect(w.get('[data-testid="patient-night-block-text"]').text()).toContain("23:00");
  });

  it("@CORE-771 AC7 sample chip is visible on the detail and the recorder", async () => {
    const d = await setup("?view=detail");
    expect(d.w.find('[data-testid="patient-demo-chip"]').exists()).toBe(true);
    const r = await setup();
    expect(r.w.find('[data-testid="patient-demo-chip"]').exists()).toBe(true);
    r.w.unmount();
  });

  it("@CORE-771 AC7 cancel leaves the recorder and goes back home", async () => {
    const { w, router } = await setup();
    await w.get('[data-testid="patient-night-cancel"]').trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe("/p"));
  });

  it("@CORE-771 AC7 selecting a night chip updates the detail", async () => {
    const { w } = await setup("?view=detail");
    const chips = w.findAll('[data-testid="patient-night-chip"]');
    expect(chips).toHaveLength(10);
    expect(chips[9].attributes("aria-pressed")).toBe("true");
    await chips[0].trigger("click");
    expect(chips[0].attributes("aria-pressed")).toBe("true");
    expect(w.get('[data-testid="patient-night-calm"]').text()).toBe("48%");
  });

  it("@CORE-771 AC7 week view shows 7 bars and tapping one selects that night", async () => {
    const { w } = await setup("?view=detail");
    await w.get('[data-testid="patient-night-view-week"]').trigger("click");
    const bars = w.findAll('[data-testid="patient-night-week-bar"]');
    expect(bars).toHaveLength(7);
    await bars[0].trigger("click");
    expect(bars[0].attributes("aria-pressed")).toBe("true");
    expect(w.get('[data-testid="patient-night-week-text"]').text()).toContain("% calm");
    await w.get('[data-testid="patient-night-view-night"]').trigger("click");
    expect(w.get('[data-testid="patient-night-calm"]').text()).toBe("62%");
  });

  it("@CORE-771 AC7 compare view shows before and now with the sample chip", async () => {
    const { w } = await setup("?view=detail");
    await w.get('[data-testid="patient-night-view-compare"]').trigger("click");
    expect(w.get('[data-testid="patient-night-compare-now"]').text()).toBe("82%");
    expect(w.findAll('[data-testid="patient-night-delta"]')).toHaveLength(3);
    expect(w.find('[data-testid="patient-demo-chip"]').exists()).toBe(true);
  });
});
