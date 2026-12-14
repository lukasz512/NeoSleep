import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { mount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { createVuetify } from "vuetify";
import { createRouter, createMemoryHistory } from "vue-router";
import { createPinia } from "pinia";
import en from "@i18n/en.json";
import pl from "@i18n/pl.json";
import mx from "@i18n/mx.json";

// The API boundary is the only fake: the composable, grouping and rows are real.
const apiFetch = vi.fn();
vi.mock("../composables/useApi", () => ({ apiFetch: (...args: unknown[]) => apiFetch(...args) }));

import AppNotificationCenter from "./AppNotificationCenter.vue";
import { useNotificationCenter } from "../composables/useNotificationCenter";

const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000).toISOString();

const ROWS = [
  {
    id: "n1",
    type: "appointment_patient_cannot_attend",
    title: "A patient can't come to an appointment",
    body: "Open NeoSleep to see the details and find a new time.",
    entity_type: "Appointment",
    entity_id: "a1",
    action_url: "/appointments",
    read_at: null,
    created_at: minutesAgo(12),
    group_count: 1,
    subject_name: "Mariana Ruiz",
    subject_at: null,
    actions: [
      { kind: "call", href: "tel:+525512345678" },
      { kind: "reschedule", href: "/appointments" },
    ],
  },
  {
    id: "n2",
    type: "questionnaire_submitted",
    title: "Questionnaire submitted",
    body: "A patient completed a questionnaire. Open NeoSleep to see the details.",
    entity_type: "QuestionnaireRequest",
    entity_id: "q1",
    action_url: "/patients/p1?tab=studies",
    read_at: null,
    created_at: minutesAgo(30),
    group_count: 3,
    subject_name: "Jorge Peña",
    subject_at: null,
    actions: [],
  },
];

function respond(body: unknown, ok = true) {
  return Promise.resolve({ ok, status: ok ? 200 : 500, json: () => Promise.resolve(body) });
}

const wrappers: VueWrapper[] = [];
beforeEach(() => {
  apiFetch.mockReset();
  apiFetch.mockImplementation((url: string) => (url.startsWith("/api/v1/notification?") ? respond({ items: ROWS, total: 2 }) : respond({})));
  useNotificationCenter().unreadCount.value = 2;
});
afterEach(() => {
  for (const w of wrappers.splice(0)) w.unmount();
  document.body.innerHTML = "";
  Object.defineProperty(window, "innerWidth", { value: 1024, configurable: true });
});

async function mountBell({ phone = false } = {}) {
  Object.defineProperty(window, "innerWidth", { value: phone ? 390 : 1024, configurable: true });
  const i18n = createI18n({ legacy: false, locale: "en", messages: { en, pl, mx } });
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: "/:p(.*)*", component: { render: () => null } }] });
  const wrapper = mount(AppNotificationCenter, { global: { plugins: [i18n, createVuetify(), router, createPinia()] }, attachTo: document.body });
  wrappers.push(wrapper);
  await router.isReady();
  return wrapper;
}

async function openBell(wrapper: VueWrapper) {
  await wrapper.get(".notif-center__bell").trigger("click");
  await flushPromises();
}

const card = () => document.querySelector<HTMLElement>('[data-testid="notification-center"]')!;
const SOURCE = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "AppNotificationCenter.vue"), "utf-8");

describe("AppNotificationCenter — glass card (CORE-4)", () => {
  describe("badge", () => {
    it("shows the unread count up to 9, then 9+, and nothing at 0", async () => {
      const wrapper = await mountBell();
      expect(wrapper.get(".notif-center__badge").text()).toBe("2");
      useNotificationCenter().unreadCount.value = 12;
      await flushPromises();
      expect(wrapper.get(".notif-center__badge").text()).toBe("9+");
      useNotificationCenter().unreadCount.value = 0;
      await flushPromises();
      expect(wrapper.find(".notif-center__badge").exists()).toBe(false);
    });
  });

  it("opens the shared glass card, with the bell as the anchor that flies in", async () => {
    const wrapper = await mountBell();
    await openBell(wrapper);
    expect(card().classList.contains("glass-popover__card")).toBe(true);
    expect(card().getAttribute("role")).toBe("dialog");
    expect(wrapper.find('.notif-center__bell [data-motion="trigger-avatar"]').exists()).toBe(true);
    expect(card().querySelector('[data-motion="avatar"]')).not.toBeNull();
  });

  it("@NEO-322 AC1 splits the list by day: Today, Yesterday, then a dated heading", async () => {
    // At midday, so "12 min ago" is Today even when the suite runs just after midnight.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2032, 0, 15, 12, 0));
    try {
      const at = (days: number, hour: number) => new Date(2032, 0, 15 - days, hour, 0).toISOString();
      const rows = [
        { ...ROWS[0]!, id: "t1", created_at: minutesAgo(12) },
        { ...ROWS[1]!, id: "y1", created_at: at(1, 18) },
        { ...ROWS[1]!, id: "d1", created_at: at(3, 9) },
      ];
      apiFetch.mockImplementation((url: string) => (url.startsWith("/api/v1/notification?") ? respond({ items: rows, total: 3 }) : respond({})));
      const wrapper = await mountBell();
      await openBell(wrapper);
      const headings = [...card().querySelectorAll(".notif-center__group-title")].map((h) => h.textContent?.trim());
      expect(headings).toHaveLength(3);
      expect(headings.slice(0, 2)).toEqual(["Today", "Yesterday"]);
      expect(headings[2]).toMatch(/12/);
      expect(card().textContent).not.toContain("Needs action");
    } finally {
      vi.useRealTimers();
    }
  });

  it("@NEO-322 AC2 a row's time is its own column that never shrinks or wraps", () => {
    const meta = SOURCE.match(/\.notif-row__meta\s*\{[\s\S]*?\}/)?.[0] ?? "";
    expect(meta).toMatch(/flex:\s*none/);
    expect(meta).toMatch(/min-width:\s*44px/);
    expect(SOURCE.match(/\.notif-row__time\s*\{[\s\S]*?\}/)?.[0] ?? "").toMatch(/white-space:\s*nowrap/);
    expect(SOURCE.match(/\.notif-center__list\s*\{[\s\S]*?\}/)?.[0] ?? "").toMatch(/overflow-x:\s*hidden/);
  });

  it("@NEO-322 AC3 the day heading is a thin tint over the glass, not an opaque strip", () => {
    const heading = SOURCE.match(/\.notif-center__group-title\s*\{[\s\S]*?\}/)?.[0] ?? "";
    expect(heading).toMatch(/background:\s*color-mix\([^;]*\b30%,\s*transparent\)/);
    expect(heading).toMatch(/backdrop-filter:\s*blur/);
  });

  describe("mark all as read (NEO-322 AC4, AC5)", () => {
    it("@NEO-322 AC5 in Unread every row and its day heading leave together, then the empty state shows", async () => {
      const wrapper = await mountBell();
      await openBell(wrapper);
      card().querySelectorAll<HTMLElement>(".notif-center__toggle button")[1]!.click();
      await flushPromises();
      vi.useFakeTimers();
      try {
        card().querySelector<HTMLElement>(".notif-center__mark-all")!.click();
        await vi.advanceTimersByTimeAsync(5000);
        await flushPromises();
        expect(card().querySelectorAll(".notif-row")).toHaveLength(0);
        expect(card().querySelectorAll(".notif-center__group-title")).toHaveLength(0);
        expect(card().querySelector("[data-testid='notif-empty']")).not.toBeNull();
      } finally {
        vi.useRealTimers();
      }
    });

    it("@NEO-322 AC5 in All the rows stay and only lose the unread look", async () => {
      const wrapper = await mountBell();
      await openBell(wrapper);
      expect(card().querySelectorAll(".notif-row--unread")).toHaveLength(2);
      card().querySelector<HTMLElement>(".notif-center__mark-all")!.click();
      await flushPromises();
      expect(card().querySelectorAll(".notif-row")).toHaveLength(2);
      expect(card().querySelectorAll(".notif-row--unread")).toHaveLength(0);
    });

    it("@NEO-322 AC4 a heading exists only while a row of its day does", async () => {
      const wrapper = await mountBell();
      await openBell(wrapper);
      const rowsPerHeading = [...card().querySelectorAll(".notif-center__group")].map((g) => g.querySelectorAll(".notif-row").length);
      expect(rowsPerHeading.length).toBeGreaterThan(0);
      expect(rowsPerHeading.every((n) => n > 0)).toBe(true);
    });
  });

  it("@NEO-322 AC6 motion is scaled, honours reduced motion, and animates enter and leave", () => {
    expect(SOURCE).toMatch(/MOTION_SCALE\s*=\s*1\.3/);
    expect(SOURCE).toMatch(/prefers-reduced-motion:\s*reduce/);
    expect(SOURCE).toMatch(/@enter="growIn"\s+@leave="collapseOut"/);
    expect(SOURCE).toMatch(/name="notif-roll"/);
  });

  it("names the patient and uses the short in-app title instead of the push copy", async () => {
    const wrapper = await mountBell();
    await openBell(wrapper);
    const first = card().querySelector<HTMLElement>('[data-testid="notif-row-n1"]')!;
    expect(first.querySelector(".notif-row__title")?.textContent?.trim()).toBe("Can't attend");
    expect(first.querySelector(".notif-row__context")?.textContent).toContain("Mariana Ruiz");
    expect(first.textContent).not.toContain("Open NeoSleep");
    expect(first.querySelector(".notif-row__time")?.textContent?.trim()).toBe("12 min");
  });

  it("shows how many events a folded row stands for", async () => {
    const wrapper = await mountBell();
    await openBell(wrapper);
    const second = card().querySelector<HTMLElement>('[data-testid="notif-row-n2"]')!;
    expect(second.querySelector(".notif-row__context")?.textContent).toContain("3 updates");
  });

  it("shows Call and Find new time only on the row that has quick actions", async () => {
    const wrapper = await mountBell();
    await openBell(wrapper);
    const actions = [...card().querySelectorAll<HTMLAnchorElement>('[data-testid="notif-row-n1"] .notif-row__action')];
    expect(actions.map((a) => [a.textContent?.trim(), a.getAttribute("href")])).toEqual([
      ["Call", "tel:+525512345678"],
      ["Find new time", "/appointments"],
    ]);
    expect(card().querySelectorAll('[data-testid="notif-row-n2"] .notif-row__action')).toHaveLength(0);
  });

  it("marks a row read when it is opened", async () => {
    const wrapper = await mountBell();
    await openBell(wrapper);
    card().querySelector<HTMLElement>('[data-testid="notif-row-n2"] .notif-row__main')!.click();
    await flushPromises();
    expect(apiFetch).toHaveBeenCalledWith("/api/v1/notification/n2/read", expect.objectContaining({ method: "PATCH" }));
  });

  describe("swipe left to mark read (phone)", () => {
    function pointer(target: EventTarget, type: string, clientX: number) {
      const e = new MouseEvent(type, { clientX, clientY: 200, button: 0, bubbles: true });
      Object.defineProperty(e, "pointerId", { value: 7 });
      target.dispatchEvent(e);
    }

    async function swipe(dx: number) {
      const wrapper = await mountBell({ phone: true });
      await openBell(wrapper);
      const row = card().querySelector<HTMLElement>('[data-testid="notif-row-n2"] .notif-row__swipe')!;
      pointer(row, "pointerdown", 300);
      pointer(window, "pointermove", 300 + dx / 2);
      pointer(window, "pointermove", 300 + dx);
      pointer(window, "pointerup", 300 + dx);
      await flushPromises();
      return row;
    }

    it("marks read past 72 px", async () => {
      await swipe(-80);
      expect(apiFetch).toHaveBeenCalledWith("/api/v1/notification/n2/read", expect.objectContaining({ method: "PATCH" }));
    });

    it("springs back from a shorter swipe without marking read", async () => {
      const row = await swipe(-40);
      expect(apiFetch).not.toHaveBeenCalledWith("/api/v1/notification/n2/read", expect.anything());
      expect(row.style.transform).toBe("");
    });
  });

  it("has no 'See all' link yet — history is its own ticket (CORE-4 D3)", async () => {
    const wrapper = await mountBell();
    await openBell(wrapper);
    expect(card().textContent).not.toMatch(/see all/i);
  });
});

describe("AppNotificationCenter bell — badge and focus (CORE-134)", () => {
  const rule = (selector: string) => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return SOURCE.match(new RegExp(`(^|\\n)${escaped}\\s*\\{[\\s\\S]*?\\}`))?.[0] ?? "";
  };

  it("does not clip the unread badge", () => {
    // VBtn sets overflow: hidden, which cut the count off at the bell's edge.
    expect(rule(".notif-center__bell")).toMatch(/overflow:\s*visible\s*!important/);
    expect(rule(".notif-center__badge")).toMatch(/z-index:\s*2/);
  });

  it("keyboard focus is a brand tint + brand ring, never Vuetify's grey", () => {
    const focus = rule(".notif-center__bell:focus-visible");
    expect(focus).toMatch(/outline:\s*none/);
    expect(focus).toMatch(/background-color:\s*rgba\(var\(--v-theme-primary\)/);
    expect(rule(".notif-center__bell::after")).toMatch(/border-color:\s*rgb\(var\(--v-theme-primary\)\)/);
    expect(rule(".notif-center__bell:focus-visible::after")).toMatch(/opacity:\s*1/);
    expect(SOURCE).not.toMatch(/\.notif-center__bell:focus(?!-visible)/);
  });

  it("turns the focus motion off for reduced motion", () => {
    expect(SOURCE).toMatch(/prefers-reduced-motion:\s*reduce[\s\S]*?\.notif-center__bell::after/);
  });
});
