import { describe, it, expect, beforeEach } from "vitest";
import { mount } from "@vue/test-utils";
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
    await w.get("textarea").setValue("woke twice");
    await w.get('[data-testid="patient-pain-save"]').trigger("click");
    expect(localStorage.getItem("patient-note")).toBe("woke twice");
    expect((mountView().get("textarea").element as HTMLTextAreaElement).value).toBe("woke twice");
  });

  it("@CORE-771 AC9 confirms after telling the clinic", async () => {
    const w = mountView();
    expect(w.find('[data-testid="patient-pain-told"]').exists()).toBe(false);
    await w.get('[data-testid="patient-pain-tell"]').trigger("click");
    expect(w.get('[data-testid="patient-pain-told"]').text()).toContain("Sent");
  });
});
