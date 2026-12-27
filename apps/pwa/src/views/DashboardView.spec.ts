import { describe, it, expect, vi, afterEach } from "vitest";
import { mount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createI18n } from "vue-i18n";
import { createVuetify } from "vuetify";
import * as vuetifyComponents from "vuetify/components";
import * as vuetifyDirectives from "vuetify/directives";
import en from "@i18n/en.json";
import { useAuthStore } from "../stores/auth";
import { __resetPlatformAdminForTests } from "../composables/usePlatformAdmin";

const platformAdmin = vi.hoisted(() => ({ value: false }));
vi.mock("../composables/useIssues", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  fetchPlatformAdmin: async () => platformAdmin.value,
}));
vi.mock("../components/dashboard/OwnerPanel.vue", () => ({ default: { template: '<div data-testid="owner-panel" />' } }));
vi.mock("../components/DeviceOrderReconciliationCard.vue", () => ({ default: { template: "<div />" } }));
vi.mock("../components/dashboard/DeviceOrderCommentsCard.vue", () => ({ default: { template: "<div />" } }));
vi.mock("../components/dashboard/LabOrderSyncCard.vue", () => ({ default: { template: "<div />" } }));
vi.mock("../components/dashboard/LabOrdersSwitchCard.vue", () => ({ default: { template: "<div />" } }));
vi.mock("../components/doctorPanel/DoctorPanel.vue", () => ({ default: { template: '<div data-testid="doctor-panel" />' } }));

import DashboardView from "./DashboardView.vue";

const mounted: VueWrapper[] = [];
afterEach(() => { for (const w of mounted.splice(0)) w.unmount(); __resetPlatformAdminForTests(); });

async function mountAs(role: string, isPlatform: boolean): Promise<VueWrapper> {
  platformAdmin.value = isPlatform;
  setActivePinia(createPinia());
  useAuthStore().user = { id: `u-${role}-${isPlatform}`, role } as never;
  const i18n = createI18n({ legacy: false, locale: "en", messages: { en } });
  const vuetify = createVuetify({ components: vuetifyComponents, directives: vuetifyDirectives });
  const w = mount(DashboardView, { global: { plugins: [i18n, vuetify] } });
  mounted.push(w);
  await flushPromises();
  return w;
}

describe("DashboardView owner Panel gate (CORE-670)", () => {
  it("@CORE-670 AC7 a platform-staff admin sees the owner Panel", async () => {
    expect((await mountAs("admin", true)).find('[data-testid="owner-panel"]').exists()).toBe(true);
  });
  it("@CORE-670 AC5 an admin who is not platform staff sees no owner Panel and no error", async () => {
    const w = await mountAs("admin", false);
    expect(w.find('[data-testid="owner-panel"]').exists()).toBe(false);
    expect(w.find(".v-alert").exists()).toBe(false);
  });
  it("@CORE-670 AC5 a doctor still sees the Doctor Panel, not the owner Panel", async () => {
    const w = await mountAs("doctor", true);
    expect(w.find('[data-testid="doctor-panel"]').exists()).toBe(true);
    expect(w.find('[data-testid="owner-panel"]').exists()).toBe(false);
  });
});
