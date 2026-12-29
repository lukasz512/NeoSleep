import { describe, it, expect, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { createRouter, createMemoryHistory } from "vue-router";
import PatientAppBar from "./PatientAppBar.vue";

vi.mock("../patient/api", () => ({ fetchMe: () => Promise.resolve({ id: "1", first_name: "Ana" }) }));

describe("PatientAppBar", () => {
  it("@CORE-771 AC5 shows the logo and an avatar with the patient's initial", async () => {
    const i18n = createI18n({ legacy: false, locale: "en", messages: { en: { "patientTop.home": "Home", "patientTop.account": "Account" } } });
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: "/p", component: { template: "<i/>" } }, { path: "/p/mas", component: { template: "<i/>" } }] });
    const w = mount(PatientAppBar, { global: { plugins: [i18n, router] } });
    await flushPromises();
    expect(w.find("img, svg").exists()).toBe(true);
    expect(w.get('[data-testid="patient-appbar-avatar"]').text()).toBe("A");
    expect(w.get('[data-testid="patient-appbar-avatar"]').attributes("href")).toBe("/p/mas");
  });
});
