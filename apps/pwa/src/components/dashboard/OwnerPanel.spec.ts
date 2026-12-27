import { describe, it, expect, vi, afterEach } from "vitest";
import { mount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { createVuetify } from "vuetify";
import { createRouter, createMemoryHistory } from "vue-router";
import * as vuetifyComponents from "vuetify/components";
import * as vuetifyDirectives from "vuetify/directives";
import en from "@i18n/en.json";

const apiFetch = vi.fn();
vi.mock("../../composables/useApi", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}));

import OwnerPanel from "./OwnerPanel.vue";

const json = (body: unknown, ok = true): Response => ({ ok, status: ok ? 200 : 500, json: async () => body }) as Response;
const daysAgo = (n: number): string => new Date(Date.now() - n * 86_400_000).toISOString();
const wi = (key: string, over: Record<string, unknown>) => ({
  id: key, key, team_key: "CORE", number: 1, title: `T ${key}`, status: "needs_review", labels: [], links: [],
  git_state: null, status_changed_at: daysAgo(1), completed_at: null, ...over,
});

const mounted: VueWrapper[] = [];
afterEach(() => { for (const w of mounted.splice(0)) w.unmount(); apiFetch.mockReset(); });

function setup(doctorsOk = true): void {
  apiFetch.mockImplementation(async (path: string) => {
    if (path.includes("/doctors/summary")) return doctorsOk ? json({ total: 12, new: 3, active: 7, inactive: 5 }) : json({}, false);
    if (path.includes("status=done")) return json({ items: [wi("CORE-1", { status: "done", completed_at: daysAgo(2) })], next_cursor: null, counts: {} });
    return json({
      items: [wi("CORE-10", { status_changed_at: daysAgo(6) }), wi("CORE-11", { status: "to_spec", labels: ["decision"], status_changed_at: daysAgo(2) })],
      next_cursor: null,
      counts: { building: 4, needs_review: 2 },
    });
  });
}

async function mountPanel(): Promise<VueWrapper> {
  const i18n = createI18n({ legacy: false, locale: "en", messages: { en } });
  const vuetify = createVuetify({ components: vuetifyComponents, directives: vuetifyDirectives });
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: "/:p(.*)*", component: { template: "<div/>" } }] });
  const w = mount(OwnerPanel, { global: { plugins: [i18n, vuetify, router] } });
  mounted.push(w);
  await flushPromises();
  return w;
}

describe("OwnerPanel (CORE-670)", () => {
  it("@CORE-670 AC1 a long queue shows the oldest eight and folds the rest behind Show all", async () => {
    apiFetch.mockImplementation(async (path: string) => {
      if (path.includes("/doctors/summary")) return json({ total: 0, new: 0, active: 0, inactive: 0 });
      if (path.includes("status=done")) return json({ items: [], next_cursor: null, counts: {} });
      const items = Array.from({ length: 10 }, (_, n) => wi(`CORE-${100 + n}`, { status_changed_at: daysAgo(20 - n) }));
      return json({ items, next_cursor: null, counts: { needs_review: 10 } });
    });
    const w = await mountPanel();
    expect(w.findAll('[data-testid="owner-development-row"]')).toHaveLength(8);
    await w.get('[data-testid="owner-development-more"]').trigger("click");
    expect(w.findAll('[data-testid="owner-development-row"]')).toHaveLength(10);
  });

  it("@CORE-670 AC1 AC2 AC4 shows waiting rows oldest first with kind and a flagged age", async () => {
    setup();
    const w = await mountPanel();
    const rows = w.findAll('[data-testid="owner-development-row"]');
    expect(rows.map((r) => r.find(".owner-panel__key").text())).toEqual(["CORE-10", "CORE-11"]);
    expect(rows[0].text()).toContain("Artifact");
    expect(rows[1].text()).toContain("Decision");
    expect(rows[0].find(".owner-panel__age").attributes("data-stale")).toBe("true");
    expect(rows[0].text()).toContain("6 d");
    expect(rows[1].find(".owner-panel__age").attributes("data-stale")).toBe("false");
  });

  it("@CORE-670 AC3 header shows Building, Needs review and Done this week", async () => {
    setup();
    const w = await mountPanel();
    expect(w.get('[data-testid="count-building"]').text()).toBe("4");
    expect(w.get('[data-testid="count-needs-review"]').text()).toBe("2");
    expect(w.get('[data-testid="count-done-week"]').text()).toBe("1");
  });

  it("@CORE-670 AC6 Doctors section sits last and shows all, new, active and inactive", async () => {
    setup();
    const w = await mountPanel();
    const sections = w.findAll(".owner-panel__section");
    expect(sections[sections.length - 1].attributes("data-testid")).toBe("owner-doctors");
    expect(["total", "new", "active", "inactive"].map((k) => w.get(`[data-testid="doctors-${k}"]`).text())).toEqual(["12", "3", "7", "5"]);
  });

  it("@CORE-670 AC6 a failed doctors call shows an error and leaves Development intact", async () => {
    setup(false);
    const w = await mountPanel();
    expect(w.find('[data-testid="owner-doctors"]').text()).toContain("Could not load the doctors summary.");
    expect(w.findAll('[data-testid="owner-development-row"]')).toHaveLength(2);
  });
});
