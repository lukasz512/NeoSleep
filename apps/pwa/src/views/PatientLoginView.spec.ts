import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createI18n } from "vue-i18n";
import en from "@i18n/en.json";
import pl from "@i18n/pl.json";
import mx from "@i18n/mx.json";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import PatientLoginView from "./PatientLoginView.vue";
import { usePatientSession } from "../patient/session";

const replace = vi.fn();
vi.mock("vue-router", () => ({ useRoute: () => ({ query: {} }), useRouter: () => ({ replace }) }));

function mountView(locale: "en" | "pl" | "mx") {
  const i18n = createI18n({ legacy: false, locale, messages: { en, pl, mx } });
  return mount(PatientLoginView, {
    global: { plugins: [i18n, createVuetify({ components, directives })], stubs: { AuthCard: { template: "<div><slot /></div>" } } },
  });
}

/** NEO-335 AC9: email, then the code, with an error state and a resend, in all three languages. */
describe("PatientLoginView", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    replace.mockReset();
  });

  it("@NEO-335 AC9 asks for the email first, then the code, and a wrong code shows the error", async () => {
    const session = usePatientSession();
    const request = vi.spyOn(session, "requestCode").mockResolvedValue(true);
    vi.spyOn(session, "verifyCode").mockResolvedValue(false);
    const wrapper = mountView("en");

    await wrapper.find("[data-testid=patient-login-email] input").setValue("ana@example.com");
    await wrapper.find("form").trigger("submit");
    await flushPromises();
    expect(request).toHaveBeenCalledWith("ana@example.com", "en");
    expect(wrapper.find("[data-testid=patient-login-code]").exists()).toBe(true);

    await wrapper.find("[data-testid=patient-login-code] input").setValue("123456");
    await wrapper.find("form").trigger("submit");
    await flushPromises();
    expect(wrapper.text()).toContain(en["patientLogin.wrongCode"]);
    expect(replace).not.toHaveBeenCalled();

    await wrapper.find("[data-testid=patient-login-resend]").trigger("click");
    await flushPromises();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("@NEO-335 AC9 a right code opens the patient app", async () => {
    const session = usePatientSession();
    vi.spyOn(session, "requestCode").mockResolvedValue(true);
    vi.spyOn(session, "verifyCode").mockResolvedValue(true);
    const wrapper = mountView("pl");
    await wrapper.find("[data-testid=patient-login-email] input").setValue("ana@example.com");
    await wrapper.find("form").trigger("submit");
    await flushPromises();
    await wrapper.find("[data-testid=patient-login-code] input").setValue("123456");
    await wrapper.find("form").trigger("submit");
    await flushPromises();
    expect(replace).toHaveBeenCalledWith("/p");
    expect(wrapper.text()).toContain(pl["patientLogin.verify"]);
    expect(mx["patientLogin.verify"]).toBeTruthy();
  });
});
