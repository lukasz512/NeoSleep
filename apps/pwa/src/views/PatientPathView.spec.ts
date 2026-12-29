import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import PatientPathView from "./PatientPathView.vue";

const i18n = createI18n({
  legacy: false,
  locale: "en",
  missingWarn: false,
  fallbackWarn: false,
  messages: { en: { "patientPath.title": "Your path", "patientDemo.chip": "Sample" } },
});

describe("PatientPathView", () => {
  it("@CORE-771 AC9 highlights the current stage, marks others and shows the demo chip", () => {
    const w = mount(PatientPathView, { global: { plugins: [i18n], stubs: { AppButton: true } } });
    const current = w.findAll('[data-state="current"]');
    expect(current).toHaveLength(1);
    expect(current[0].attributes("aria-current")).toBe("step");
    expect(w.findAll('[data-state="done"]')).toHaveLength(3);
    expect(w.findAll('[data-state="upcoming"]')).toHaveLength(1);
    expect(w.find('[data-testid="patient-path-locked"]').exists()).toBe(true);
    expect(w.find('[data-testid="patient-demo-chip"]').exists()).toBe(true);
  });
});
