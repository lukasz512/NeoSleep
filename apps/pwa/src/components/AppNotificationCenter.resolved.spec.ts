import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { mount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { createVuetify } from "vuetify";
import { createRouter, createMemoryHistory } from "vue-router";
import { createPinia } from "pinia";
import en from "@i18n/en.json";
import pl from "@i18n/pl.json";
import mx from "@i18n/mx.json";

const apiFetch = vi.fn();
vi.mock("../composables/useApi", () => ({ apiFetch: (...args: unknown[]) => apiFetch(...args) }));

import AppNotificationCenter from "./AppNotificationCenter.vue";
import { useNotificationCenter } from "../composables/useNotificationCenter";

const base = {
  id: "n1",
  type: "appointment_patient_unconfirmed",
  title: "A patient hasn't confirmed",
  body: null,
  entity_type: "Appointment",
  entity_id: "a1",
  action_url: "/calendar?appointment=a1",
  read_at: null,
  created_at: new Date(Date.now() - 12 * 60_000).toISOString(),
  group_count: 1,
  subject_name: "Pani Anna Frąckowska",
  subject_at: "2026-12-11T16:30:00.000Z",
  actions: [
    { kind: "call", href: "tel:+48600000000" },
    { kind: "reschedule", href: "/calendar?appointment=a1" },
  ],
  resolution: null,
};

const wrappers: VueWrapper[] = [];
beforeEach(() => {
  apiFetch.mockReset();
  useNotificationCenter().unreadCount.value = 1;
});
afterEach(() => {
  for (const w of wrappers.splice(0)) w.unmount();
  document.body.innerHTML = "";
});

async function openWith(rows: unknown[]) {
  apiFetch.mockImplementation((url: string) =>
    Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(url.startsWith("/api/v1/notification?") ? { items: rows, total: rows.length } : {}) }),
  );
  Object.defineProperty(window, "innerWidth", { value: 1024, configurable: true });
  const i18n = createI18n({ legacy: false, locale: "en", messages: { en, pl, mx } });
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: "/:p(.*)*", component: { render: () => null } }] });
  const wrapper = mount(AppNotificationCenter, { global: { plugins: [i18n, createVuetify(), router, createPinia()] }, attachTo: document.body });
  wrappers.push(wrapper);
  await router.isReady();
  await wrapper.get(".notif-center__bell").trigger("click");
  await flushPromises();
}

const card = () => document.querySelector<HTMLElement>('[data-testid="notification-center"]')!;

describe("AppNotificationCenter — settled rows", () => {
  it("@CORE-437 AC1 a still-open visit keeps its buttons under Needs action", async () => {
    await openWith([base]);
    expect(card().querySelector(".notif-center__group-title--action")).not.toBeNull();
    expect(card().querySelectorAll('[data-testid="notif-row-n1"] .notif-row__action')).toHaveLength(2);
  });

  it("@CORE-437 AC2 a settled row has no buttons, leaves Needs action and says why", async () => {
    await openWith([{ ...base, actions: [], resolution: "confirmed" }]);
    expect(card().querySelector(".notif-center__group-title--action")).toBeNull();
    expect(card().querySelectorAll('[data-testid="notif-row-n1"] .notif-row__action')).toHaveLength(0);
    expect(card().querySelector('[data-testid="notif-resolved-n1"]')?.textContent?.trim()).toBe("Patient confirmed");
  });

  it("@CORE-437 AC3 the visit date is its own line and the buttons share the row's surface", async () => {
    await openWith([base]);
    const row = card().querySelector<HTMLElement>('[data-testid="notif-row-n1"]')!;
    const lines = [...row.querySelectorAll(".notif-row__context")].map((l) => l.textContent?.trim());
    expect(lines[0]).toBe("Pani Anna Frąckowska");
    expect(lines[1]).toMatch(/Dec/);
    expect(row.querySelector(".notif-row__swipe .notif-row__actions")).not.toBeNull();
  });

  it("@CORE-437 AC4 a bounced email has its own title in every language", () => {
    for (const messages of [en, pl, mx] as Record<string, string>[]) {
      expect(messages["notificationCenter.types.patient_email_bounced"]).toBeTruthy();
    }
  });
});
