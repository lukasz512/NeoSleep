// CORE-492: the calendar remembers the view (day / week / month) and the ticked kinds per user.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { mount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { setActivePinia, createPinia } from "pinia";
import { createI18n } from "vue-i18n";
import { createVuetify } from "vuetify";
import * as vuetifyComponents from "vuetify/components";
import * as vuetifyDirectives from "vuetify/directives";
import { createRouter, createMemoryHistory } from "vue-router";
import { setPrefsIdentity, prefsKey, readPref } from "@prefs";
import en from "@i18n/en.json";
import { routes } from "../router/routes";
import { useAuthStore } from "../stores/auth";
import "../components/EventForm.vue";
import "../components/AppointmentDialog.vue";
import "../components/AppointmentDetailDialog.vue";
import CalendarView from "./CalendarView.vue";

const apiFetch = vi.fn();
vi.mock("../composables/useApi", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}));
vi.mock("../composables/useNotifications", () => ({ useNotifications: () => ({ show: vi.fn() }) }));

const me = { tenant: "acme", userId: "u-1" };
const wrappers: VueWrapper[] = [];

async function mountView(role = "manager") {
  setActivePinia(createPinia());
  useAuthStore().user = { id: me.userId, tenant: me.tenant, email: "qa@clinic.test", role } as ReturnType<typeof useAuthStore>["user"];
  const i18n = createI18n({ legacy: false, locale: "en", messages: { en } });
  const vuetify = createVuetify({ components: vuetifyComponents, directives: vuetifyDirectives });
  const router = createRouter({ history: createMemoryHistory(), routes });
  await router.push("/calendar");
  await router.isReady();
  const wrapper = mount(CalendarView, { global: { plugins: [i18n, vuetify, router] } });
  wrappers.push(wrapper);
  await flushPromises();
  return wrapper;
}

beforeEach(() => {
  localStorage.clear();
  apiFetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ items: [] }) } as Response);
  setPrefsIdentity(me);
});
afterEach(() => {
  for (const w of wrappers.splice(0)) w.unmount();
  apiFetch.mockReset();
  setPrefsIdentity(null);
});

describe("CalendarView › rep start screen (CORE-644)", () => {
  for (const role of ["rep", "kam", "msl"]) {
    it(`@CORE-644 AC2 ${role} opens on the day view without a saved pick`, async () => {
      const view = await mountView(role);
      expect(view.find(".cal__body--day").exists()).toBe(true);
    });
  }

  it("@CORE-644 AC2 a view the rep picked earlier still wins", async () => {
    const first = await mountView("rep");
    await first.find('[data-testid="calendar-view-month"]').trigger("click");
    await flushPromises();
    await vi.waitFor(() => expect(readPref(localStorage, prefsKey(me, "view:calendar:type"))).toBe("month"));
    first.unmount();
    const second = await mountView("rep");
    expect(second.find(".cal__body--day").exists()).toBe(false);
  });

  it("@CORE-644 AC3 Today brings the day view back from another day", async () => {
    const view = await mountView("rep");
    const title = view.find('[data-testid="calendar-title"]').text();
    await view.find('[data-testid="calendar-next"]').trigger("click");
    await flushPromises();
    expect(view.find('[data-testid="calendar-title"]').text()).not.toBe(title);
    await view.find('[data-testid="calendar-today"]').trigger("click");
    await flushPromises();
    expect(view.find('[data-testid="calendar-title"]').text()).toBe(title);
    expect(view.find(".cal__body--day").exists()).toBe(true);
  });
});

describe("CalendarView › remembered choices (CORE-492)", () => {
  it("@CORE-492 AC2 the chosen view comes back on the next visit", async () => {
    const first = await mountView();
    await first.find('[data-testid="calendar-view-day"]').trigger("click");
    await flushPromises();
    await vi.waitFor(() => expect(readPref(localStorage, prefsKey(me, "view:calendar:type"))).toBe("day"));
    first.unmount();

    const second = await mountView();
    expect(second.find(".cal__body--day").exists()).toBe(true);
  });

  it("@CORE-508 AC1 opening a day from the month grid does not replace the saved view", async () => {
    const view = await mountView();
    await view.find('[data-testid="calendar-view-month"]').trigger("click");
    await flushPromises();
    await vi.waitFor(() => expect(readPref(localStorage, prefsKey(me, "view:calendar:type"))).toBe("month"));
    await view.find('[data-testid="calendar-day"]').trigger("click");
    await flushPromises();
    await view.find('[data-testid="calendar-list-open-day"]').trigger("click");
    await flushPromises();
    await new Promise((r) => setTimeout(r, 400));
    expect(view.find(".cal__body--day").exists()).toBe(true);
    expect(readPref(localStorage, prefsKey(me, "view:calendar:type"))).toBe("month");
  });

  it("@CORE-492 AC3 the unticked calendar kinds come back on the next visit", async () => {
    const first = await mountView();
    await first.find('[data-testid="calendar-filter-encounter"]').setValue(false);
    await vi.waitFor(() =>
      expect(readPref(localStorage, prefsKey(me, "view:calendar:kinds"))).toEqual({ appointment: true, encounter: false }),
    );
    first.unmount();

    const second = await mountView();
    expect((second.find('[data-testid="calendar-filter-encounter"]').element as HTMLInputElement).checked).toBe(false);
    expect((second.find('[data-testid="calendar-filter-appointment"]').element as HTMLInputElement).checked).toBe(true);
  });
});
