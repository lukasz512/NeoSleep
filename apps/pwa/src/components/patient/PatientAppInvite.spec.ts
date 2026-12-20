import { describe, it, expect, afterEach, vi, beforeEach } from "vitest";
import { mount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { createVuetify } from "vuetify";
import * as vuetifyComponents from "vuetify/components";
import * as vuetifyDirectives from "vuetify/directives";
import { createI18n } from "vue-i18n";
import { createPinia, setActivePinia } from "pinia";
import en from "@i18n/en.json";
import PatientAppInvite from "./PatientAppInvite.vue";

/** NEO-344: the clinic sends the patient-app invite from the patient card. */
const apiFetch = vi.fn();
vi.mock("../../composables/useApi", () => ({ apiFetch: (...a: unknown[]) => apiFetch(...a) }));

const mounted: VueWrapper[] = [];
afterEach(() => {
  for (const w of mounted.splice(0)) w.unmount();
  apiFetch.mockReset();
});
beforeEach(() => setActivePinia(createPinia()));

const json = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body });

async function mountCard(email: string | null = "ana@example.com") {
  const vuetify = createVuetify({ components: vuetifyComponents, directives: vuetifyDirectives });
  const i18n = createI18n({ legacy: false, locale: "en", messages: { en } });
  const w = mount(PatientAppInvite, { props: { patientId: "p1", email }, global: { plugins: [i18n, vuetify] } });
  mounted.push(w);
  await flushPromises();
  return w;
}

describe("PatientAppInvite", () => {
  it("@NEO-344 AC2 sending posts the invite and the card then says where it went", async () => {
    let sent = false;
    apiFetch.mockImplementation(async (_url: string, init?: { method?: string }) => {
      if (init?.method === "POST") {
        sent = true;
        return json({ sent_to: "a***@example.com" }, 201);
      }
      return json(sent ? { status: "sent", sent_to: "a***@example.com" } : { status: "none" });
    });
    const w = await mountCard();
    expect(w.get("[data-testid=app-invite-status]").text()).toContain("not been invited");
    await w.get("[data-testid=app-invite-send]").trigger("click");
    await flushPromises();
    expect(apiFetch).toHaveBeenCalledWith("/api/v1/patient/p1/app-invite", expect.objectContaining({ method: "POST" }));
    expect(w.get("[data-testid=app-invite-status]").text()).toContain("a***@example.com");
  });

  it("@NEO-344 AC3 a patient without an email cannot be sent an invite and the card says why", async () => {
    apiFetch.mockResolvedValue(json({ status: "none" }));
    const w = await mountCard(null);
    expect(w.get("[data-testid=app-invite-send]").attributes("disabled")).toBeDefined();
    expect(w.text()).toContain("Add the patient's email");
  });
});
