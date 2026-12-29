import { afterEach, describe, it, expect, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import en from "@i18n/en.json";
import pl from "@i18n/pl.json";
import mx from "@i18n/mx.json";
import PatientProgressView from "./PatientProgressView.vue";
import * as api from "../patient/api";

vi.mock("@api", async (orig) => ({ ...(await orig<Record<string, unknown>>()), reportCaught: vi.fn() }));

function mountView(locale: "en" | "pl" | "mx" = "en") {
  const i18n = createI18n({ legacy: false, locale, messages: { en, pl, mx } });
  return mount(PatientProgressView, {
    global: {
      plugins: [i18n],
      stubs: { AppLoadingState: { template: "<div />" }, AppButton: { template: "<button><slot /></button>" } },
    },
  });
}

const night = (date: string, calm: number): api.PatientNight => ({ date, calm_pct: calm, hours_slept: 7, device_worn: true, sleepiness: 2, jaw_pain: false });

describe("PatientProgressView", () => {
  afterEach(() => vi.restoreAllMocks());

  it("@NEO-348 AC3 shows the empty state in every locale and the error state when the load fails", async () => {
    vi.spyOn(api, "fetchNights").mockResolvedValue({ items: [] });
    for (const [locale, bundle] of [["en", en], ["pl", pl], ["mx", mx]] as const) {
      const w = mountView(locale);
      await flushPromises();
      expect(w.text()).toContain(bundle["patientProgress.none"]);
      expect(w.find("[data-testid=patient-night-form]").exists()).toBe(true);
    }
    vi.spyOn(api, "fetchNights").mockRejectedValue(new Error("boom"));
    const w = mountView();
    await flushPromises();
    expect(w.find("[data-testid=patient-progress-error]").exists()).toBe(true);
  });

  it("@NEO-348 AC3 lists the nights with the recent average, and a failed save shows the error", async () => {
    vi.spyOn(api, "fetchNights").mockResolvedValue({ items: [night("2026-12-02", 90), night("2026-12-01", 70)] });
    const w = mountView();
    await flushPromises();
    expect(w.findAll("[data-testid=patient-night-item]")).toHaveLength(2);
    expect(w.text()).toContain("80% calm");
    vi.spyOn(api, "saveNightEntry").mockRejectedValue(new Error("boom"));
    await w.find("[data-testid=patient-night-form]").trigger("submit");
    await flushPromises();
    expect(w.find("[data-testid=patient-night-save-error]").exists()).toBe(true);
  });
});
