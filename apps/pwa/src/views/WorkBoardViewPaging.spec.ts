import { describe, it, expect, vi, afterEach } from "vitest";
import { mount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { setActivePinia, createPinia } from "pinia";
import { createVuetify } from "vuetify";
import * as vuetifyComponents from "vuetify/components";
import * as vuetifyDirectives from "vuetify/directives";
import { createRouter, createMemoryHistory } from "vue-router";
import en from "@i18n/en.json";
import WorkBoardView from "./WorkBoardView.vue";
import type { WorkItem, WorkTeam } from "../types/workBoard";

/** Board paging and server-side filters (CORE-195 AC7, AC8). Kept apart from WorkBoardView.spec.ts on purpose (CORE-197). */
const apiFetch = vi.fn();
vi.mock("../composables/useApi", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  apiFetch: (...args: unknown[]) => apiFetch(...args),
  backgroundApiFetch: (...args: unknown[]) => apiFetch(...args),
}));

const TEAMS: WorkTeam[] = [
  { key: "CORE", name: "NeoCRM Core", kind: "platform" },
  { key: "NEO", name: "NeoSleep", kind: "client" },
];
const CLOSED = ["done", "canceled"];

function item(key: string, overrides: Partial<WorkItem> = {}): WorkItem {
  return {
    id: `id-${key}`,
    key,
    team_key: key.split("-")[0]!,
    number: Number(key.split("-")[1]),
    title: `Title of ${key}`,
    problem: null,
    change: null,
    done_when: null,
    status: "backlog",
    priority: 0,
    labels: [],
    links: [],
    branch: null,
    assignee: null,
    due_date: null,
    source: "manual",
    created_at: "2026-10-01T10:00:00Z",
    updated_at: "2026-10-01T10:00:00Z",
    status_changed_at: "2026-10-01T10:00:00Z",
    completed_at: null,
    git_state: null,
    git_sha: null,
    git_checked_at: null,
    verify_state: null,
    verify_checked_at: null,
    verify_run_url: null,
    verify_results: null,
    fix_item: null,
    ...overrides,
  };
}

function ok(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body } as Response;
}

/** The list endpoint in miniature: closed hidden unless asked, `limit` pages one status, counts per status. */
function serve(items: WorkItem[]): void {
  apiFetch.mockImplementation(async (path: string) => {
    if (path.endsWith("/platform/work/teams")) return ok({ items: TEAMS });
    if (path.endsWith("/platform/work/labels") || path.endsWith("/session-tokens")) return ok({ items: [] });
    if (path.endsWith("/platform/work/people")) return ok({ items: [{ email: "ann@x.io", name: "Ann" }] });
    if (!path.split("?")[0]!.endsWith("/platform/work/items")) return ok({ item: items[0], events: [], attachments: [] });
    const params = new URLSearchParams(path.split("?")[1] ?? "");
    const statuses = params.get("status")?.split(",");
    const q = params.get("q")?.toLowerCase();
    const wanted = items.filter((i) => {
      if (params.get("team") && i.team_key !== params.get("team")) return false;
      if (params.get("assignee") && i.assignee !== params.get("assignee")) return false;
      if (q && !`${i.key} ${i.title}`.toLowerCase().includes(q)) return false;
      if (statuses) return statuses.includes(i.status);
      return params.get("closed") === "1" || !CLOSED.includes(i.status);
    });
    // Counts cover every status of the filtered set, closed ones included, whatever is listed.
    const counts: Record<string, number> = {};
    for (const i of items) {
      if (params.get("team") && i.team_key !== params.get("team")) continue;
      if (params.get("assignee") && i.assignee !== params.get("assignee")) continue;
      if (q && !`${i.key} ${i.title}`.toLowerCase().includes(q)) continue;
      counts[i.status] = (counts[i.status] ?? 0) + 1;
    }
    const limit = Number(params.get("limit") ?? 0);
    const copy = (list: WorkItem[]) => list.map((i) => ({ ...i, labels: [...i.labels] }));
    if (!limit) return ok({ items: copy(wanted), next_cursor: null, counts });
    const start = Number(params.get("cursor") ?? 0);
    const slice = wanted.slice(start, start + limit);
    return ok({ items: copy(slice), next_cursor: start + limit < wanted.length ? String(start + limit) : null, counts });
  });
}

/** The query strings of every list call so far. */
const listCalls = () =>
  apiFetch.mock.calls.map((c) => String(c[0])).filter((p) => p.split("?")[0]!.endsWith("/platform/work/items"));

const wrappers: VueWrapper[] = [];
afterEach(() => {
  for (const w of wrappers.splice(0)) w.unmount();
  apiFetch.mockReset();
  localStorage.clear();
  vi.useRealTimers();
});

async function render(search = ""): Promise<VueWrapper> {
  window.innerWidth = 1280;
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: "/platform/board", component: WorkBoardView }] });
  await router.push(`/platform/board${search}`);
  setActivePinia(createPinia());
  const i18n = createI18n({ legacy: false, locale: "en", messages: { en } });
  const vuetify = createVuetify({ components: vuetifyComponents, directives: vuetifyDirectives });
  const wrapper = mount(WorkBoardView, { global: { plugins: [i18n, vuetify, router] }, attachTo: document.body });
  wrappers.push(wrapper);
  await flushPromises();
  return wrapper;
}

const doneCards = (w: VueWrapper) => w.get("[data-testid='work-column-done']").findAll("[data-testid^='work-card-CORE']").length;

describe("board paging", () => {
  it("@CORE-195 AC7 shows Done folded with its count, loads nothing closed on open, opens to 25 and Show more pages on", async () => {
    serve(Array.from({ length: 30 }, (_, i) => item(`CORE-${i + 1}`, { status: "done" })));
    const wrapper = await render();
    // Visible but folded: the count is there, the cards are not.
    expect(wrapper.get("[data-testid='work-column-done']").classes()).toContain("work-columns__column--folded");
    expect(wrapper.get("[data-testid='work-column-done'] .work-columns__count").text()).toBe("30");
    expect(doneCards(wrapper)).toBe(0);
    // Nothing closed was asked for on open.
    expect(listCalls().some((p) => /closed=1|status=[^&]*done/.test(p))).toBe(false);

    await wrapper.get("[data-testid='work-column-done']").trigger("click");
    await flushPromises();
    expect(wrapper.get("[data-testid='work-column-done']").classes()).not.toContain("work-columns__column--folded");
    expect(doneCards(wrapper)).toBe(25);
    expect(wrapper.get("[data-testid='work-column-done'] .work-columns__count").text()).toBe("30");

    await wrapper.get("[data-testid='work-column-done'] [data-testid='work-board-more']").trigger("click");
    await flushPromises();
    expect(doneCards(wrapper)).toBe(30);
    expect(wrapper.find("[data-testid='work-column-done'] [data-testid='work-board-more']").exists()).toBe(false);
  });
});

describe("board filters", () => {
  it("@CORE-195 AC8 sends team, assignee and text to the server and refetches, text debounced", async () => {
    serve([
      item("CORE-1", { assignee: "ann@x.io", title: "Alpha" }),
      item("CORE-2", { assignee: "bob@x.io", title: "Beta" }),
      item("NEO-3", { assignee: "ann@x.io", title: "Gamma" }),
    ]);
    const wrapper = await render("?assignee=ann@x.io");
    // The assignee from the URL reaches the server and narrows the board.
    expect(listCalls().some((p) => p.includes("assignee=ann%40x.io") || p.includes("assignee=ann@x.io"))).toBe(true);
    expect(wrapper.find("[data-testid='work-card-CORE-1']").exists()).toBe(true);
    expect(wrapper.find("[data-testid='work-card-CORE-2']").exists()).toBe(false);
    expect(wrapper.find("[data-testid='work-board-assignee']").exists() || wrapper.find("[data-testid='work-board-filters-open']").exists()).toBe(true);

    // Team change refetches with the team.
    const neo = wrapper.get("[data-testid='work-board-teams']").findAll("button").find((b) => b.text() === "NEO")!;
    await neo.trigger("click");
    await flushPromises();
    expect(listCalls().at(-1)).toContain("team=NEO");
    expect(wrapper.find("[data-testid='work-card-NEO-3']").exists()).toBe(true);
    expect(wrapper.find("[data-testid='work-card-CORE-1']").exists()).toBe(false);

    // Typing sends nothing until the pause, then one request with the text.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const before = listCalls().length;
    const input = wrapper.get("[data-testid='work-board-search'] input");
    await input.setValue("Gam");
    await input.setValue("Gamma");
    expect(listCalls().length).toBe(before);
    await vi.advanceTimersByTimeAsync(1000);
    await flushPromises();
    const sent = listCalls().slice(before);
    expect(sent.filter((p) => p.includes("q=Gamma"))).not.toHaveLength(0);
    expect(sent.some((p) => p.includes("q=Gam&") || p.endsWith("q=Gam"))).toBe(false);
  });
});
