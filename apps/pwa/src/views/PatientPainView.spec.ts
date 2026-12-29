import { describe, it, expect, beforeEach } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import PatientPainView from "./PatientPainView.vue";

const i18n = createI18n({
  legacy: false,
  locale: "en",
  missingWarn: false,
  fallbackWarn: false,
  messages: { en: { "patientPain.advice": "Warm compresses 15-20 min", "patientPain.told": "Sent", "patientDemo.chip": "Sample" } },
});

const mountView = () =>
  mount(PatientPainView, { global: { plugins: [i18n, createVuetify({ components })], stubs: { AppButton: { template: "<button @click=\"$emit('click')\"><slot /></button>" } } } });

describe("PatientPainView", () => {
  beforeEach(() => localStorage.clear());

  it("@CORE-771 AC9 shows the advice", () => {
    expect(mountView().get('[data-testid="patient-pain-advice"]').text()).toContain("Warm compresses");
  });

  it("@CORE-771 AC9 saves the note to localStorage and restores it on reload", async () => {
    const w = mountView();
    await w.get('[data-testid="patient-pain-open"]').trigger("click");
    await w.get("textarea").setValue("woke twice");
    await w.get('[data-testid="patient-pain-save"]').trigger("click");
    expect(localStorage.getItem("patient-note")).toBe("woke twice");
    const again = mountView();
    expect(again.get('[data-testid="patient-pain-preview"]').text()).toBe("woke twice");
    await again.get('[data-testid="patient-pain-open"]').trigger("click");
    expect((again.get("textarea").element as HTMLTextAreaElement).value).toBe("woke twice");
  });

  it("@CORE-771 AC9 the note sheet opens, and closes on backdrop tap or the neutral Close button", async () => {
    const w = mountView();
    expect(w.find('[data-testid="patient-pain-sheet"]').exists()).toBe(false);
    await w.get('[data-testid="patient-pain-open"]').trigger("click");
    expect(w.find('[data-testid="patient-pain-sheet"]').exists()).toBe(true);
    await w.get('[data-testid="patient-pain-backdrop"]').trigger("click");
    await flushPromises();
    expect(w.find('[data-testid="patient-pain-sheet"]').exists()).toBe(false);
    await w.get('[data-testid="patient-pain-open"]').trigger("click");
    const close = w.get('[data-testid="patient-pain-close"]');
    expect(close.classes().join(" ")).not.toMatch(/error|red/);
    await close.trigger("click");
    await flushPromises();
    expect(w.find('[data-testid="patient-pain-sheet"]').exists()).toBe(false);
  });

  it("@CORE-771 AC9 confirms after telling the clinic", async () => {
    const w = mountView();
    expect(w.find('[data-testid="patient-pain-told"]').exists()).toBe(false);
    await w.get('[data-testid="patient-pain-tell"]').trigger("click");
    expect(w.get('[data-testid="patient-pain-told"]').text()).toContain("Sent");
  });
});
