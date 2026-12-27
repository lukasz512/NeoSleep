import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createI18n } from "vue-i18n";
import { ref } from "vue";
import en from "@i18n/en.json";

const push = vi.fn();
vi.mock("vue-router", () => ({ useRouter: () => ({ push }) }));
vi.mock("../composables/useApi", async (orig) => ({
  ...(await orig<typeof import("../composables/useApi")>()),
  apiFetch: vi.fn(),
}));
vi.mock("../composables/useAiChat", async (orig) => ({
  ...(await orig<typeof import("../composables/useAiChat")>()),
  askNeoSleepAi: vi.fn(),
}));
vi.mock("../composables/useVisibleNavRoutes", () => ({
  useVisibleNavRoutes: () => ({
    visibleNavItems: ref([
      { path: "/patients", name: "patients", label: "Patients" },
      { path: "/calendar", name: "calendar", label: "Calendar" },
    ]),
  }),
}));

import { apiFetch } from "../composables/useApi";
import { askNeoSleepAi } from "../composables/useAiChat";
import { SEARCH_DEBOUNCE_MS } from "../composables/useGlobalSearch";
import { useAuthStore } from "../stores/auth";
import GlobalSearchPalette from "./GlobalSearchPalette.vue";
import paletteSource from "./GlobalSearchPalette.vue?raw";

const groups = {
  patients: [{ id: "p1", label: "Ana Lopez", sublabel: "MX", region: "MX" }],
  practitioners: [{ id: "d1", label: "Dr Ruiz", sublabel: "", region: "MX" }],
  organizations: [{ id: "o1", label: "Clinica Norte", sublabel: "", region: "MX" }],
};

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

let wrapper: VueWrapper | undefined;

function mountPalette(role: "admin" | "rep" = "admin") {
  const pinia = createPinia();
  setActivePinia(pinia);
  useAuthStore().$patch({ user: { id: "u1", role } as never });
  const i18n = createI18n({ legacy: false, locale: "en", messages: { en: en as never }, missingWarn: false });
  wrapper = mount(GlobalSearchPalette, {
    props: { open: true },
    global: { plugins: [pinia, i18n], stubs: { teleport: true } },
    attachTo: document.body,
  });
  return wrapper;
}

async function typeTerm(w: VueWrapper, text: string) {
  await w.get('[data-testid="gs-input"]').setValue(text);
  await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);
  await flushPromises();
}

beforeEach(() => {
  vi.useFakeTimers();
  push.mockReset();
  vi.mocked(apiFetch).mockReset();
  vi.mocked(askNeoSleepAi).mockReset();
  vi.mocked(apiFetch).mockImplementation(async (url) => (String(url).includes("/library/") ? reply(200, { items: [] }) : reply(200, groups)));
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  vi.useRealTimers();
});

describe("GlobalSearchPalette (CORE-292)", () => {
  it("@CORE-371 AC1 no keyboard focus ring on open, it appears only after Tab", async () => {
    const w = mountPalette();
    expect(w.get(".gs-root").classes()).not.toContain("gs-root--kbd");
    await w.get('[role="dialog"]').trigger("keydown", { key: "Tab" });
    expect(w.get(".gs-root").classes()).toContain("gs-root--kbd");
  });

  // jsdom cannot paint, so the glow contract is asserted on the stylesheet; the real frames are in the Artifact.
  it("@CORE-390 AC2 the overlay blur transitions with the panel and the phone sheet still clips", () => {
    const css = paletteSource.slice(paletteSource.indexOf("<style"));
    const panelRule = css.match(/\n\.gs-panel \{[^}]*\}/)?.[0] ?? "";
    expect(panelRule).not.toMatch(/overflow:\s*hidden/);
    expect(css).toMatch(/\.gs-root--phone \.gs-panel \{[^}]*overflow:\s*hidden/);
    expect(css).toMatch(/@property --gs-a/);
    expect(css).toMatch(/\.gs-scrim \{[^}]*transition:[^;]*backdrop-filter/);
  });

  it("@CORE-390 AC3 the glow mask never mixes % and px stops, so it cannot haze the whole panel", () => {
    const css = paletteSource.slice(paletteSource.indexOf("<style"));
    const edgeMasks = css.match(/linear-gradient\(to (?:top|bottom|left|right),[^)]*\)[^)]*\)[^)]*\)[^)]*\)/g) ?? [];
    expect(edgeMasks.length).toBeGreaterThanOrEqual(4);
    for (const m of edgeMasks) expect(m).not.toMatch(/%/);
  });

  it("@CORE-390 AC4 closing is quick: the blur and the panel leave faster than they enter", () => {
    const css = paletteSource.slice(paletteSource.indexOf("<style"));
    const ms = (re: RegExp) => Number(css.match(re)?.[1] ?? Infinity);
    expect(ms(/\.gs-leave-active \.gs-scrim \{[^}]*transition-duration:\s*(\d+)ms/)).toBeLessThanOrEqual(160);
    expect(ms(/\.gs-leave-active \.gs-panel \{[^}]*transition-duration:\s*(\d+)ms/)).toBeLessThanOrEqual(160);
    expect(ms(/\.gs-leave-active \{[^}]*transition-duration:\s*(\d+)ms/)).toBeLessThanOrEqual(160);
    expect(css).toMatch(/\.gs-scrim \{[^}]*320ms/);
  });

  it("@CORE-390 AC6 the colours reach outside the panel and the blur drops within 60ms on close", () => {
    const css = paletteSource.slice(paletteSource.indexOf("<style"));
    expect(css).toMatch(/@keyframes gs-halo[\s\S]*?0 0 \d+px \d+px rgb\(255 122 200/);
    expect(css).toMatch(/\.gs-leave-active \.gs-scrim \{[^}]*transition-duration:\s*\d+ms,\s*60ms,\s*60ms/);
    expect(css).toMatch(/prefers-reduced-motion[\s\S]*\.gs-root \.gs-panel,[\s\S]*animation:\s*none/);
  });

  it("@CORE-390 AC5 the glow is deep and bright enough to see, still px-only", () => {
    const css = paletteSource.slice(paletteSource.indexOf("<style"));
    const depths = [...css.matchAll(/linear-gradient\(to (?:top|bottom|left|right),[^\n]*/g)].map((m) =>
      Math.max(...[...m[0].matchAll(/(\d+)px/g)].map((p) => Number(p[1]))),
    );
    expect(depths.length).toBeGreaterThanOrEqual(4);
    for (const d of depths) expect(d).toBeGreaterThanOrEqual(16);
    expect(css).toMatch(/gs-lit-shadow[\s\S]*?opacity:\s*1\b/);
  });

  it("is a modal dialog with a combobox wired to a listbox", () => {
    const w = mountPalette();
    const dialog = w.get('[role="dialog"]');
    expect(dialog.attributes("aria-modal")).toBe("true");
    const input = w.get('[data-testid="gs-input"]');
    expect(input.attributes("role")).toBe("combobox");
    expect(input.attributes("aria-controls")).toBe(w.get('[role="listbox"]').attributes("id"));
  });

  it("is absent from the DOM when closed", () => {
    const w = mountPalette();
    return w.setProps({ open: false }).then(() => {
      expect(w.find('[role="dialog"]').exists()).toBe(false);
    });
  });

  it("lists the visible pages before anything is typed", () => {
    const w = mountPalette();
    const labels = w.findAll('[role="option"]:not([data-testid^="gs-action-"])').map((o) => o.text());
    expect(labels).toHaveLength(2);
  });

  it("shows record groups after the debounce and opens a hit with the right route", async () => {
    const w = mountPalette();
    await typeTerm(w, "ana");
    expect(w.text()).toContain("Ana Lopez");
    expect(w.text()).toContain("Dr Ruiz");
    await w.get('[data-testid="gs-option-patient-p1"]').trigger("click");
    expect(push).toHaveBeenCalledWith({ name: "patient-detail", params: { id: "p1" } });
    await w.get('[data-testid="gs-option-practitioner-d1"]').trigger("click");
    expect(push).toHaveBeenCalledWith({ name: "hcp-detail", params: { id: "d1" } });
    await w.get('[data-testid="gs-option-organization-o1"]').trigger("click");
    expect(push).toHaveBeenCalledWith({ name: "hco-detail", params: { id: "o1" } });
    expect(w.emitted("update:open")?.at(-1)).toEqual([false]);
  });

  it("moves the active option with the arrows and activates it with Enter", async () => {
    const w = mountPalette();
    const input = w.get('[data-testid="gs-input"]');
    await input.trigger("keydown", { key: "ArrowDown" });
    const active = input.attributes("aria-activedescendant");
    expect(active).toBeTruthy();
    expect(w.get(`#${active}`).attributes("aria-selected")).toBe("true");
    await input.trigger("keydown", { key: "Enter" });
    expect(push).toHaveBeenCalledTimes(1);
  });

  it("ignores Enter while an IME composition is running", async () => {
    const w = mountPalette();
    const input = w.get('[data-testid="gs-input"]');
    await input.trigger("keydown", { key: "ArrowDown" });
    await input.trigger("keydown", { key: "Enter", isComposing: true });
    expect(push).not.toHaveBeenCalled();
  });

  it("announces the result count in a live region", async () => {
    const w = mountPalette();
    await typeTerm(w, "ana");
    expect(w.get('[aria-live="polite"]').text()).toContain("3 results");
  });

  it("says so when the search is rate limited or fails", async () => {
    vi.mocked(apiFetch).mockImplementation(async (url) => (String(url).includes("/library/") ? reply(200, { items: [] }) : reply(429, {})));
    const w = mountPalette();
    await typeTerm(w, "ana");
    expect(w.get('[data-testid="gs-status"]').text()).toBe(en["search.rate_limited"]);
  });

  it.each(["admin", "rep"] as const)(
    "@NEO-291 AC2 offers Ask AI to the %s role (not admin-only)",
    async (role) => {
      const w = mountPalette(role);
      await typeTerm(w, "ana");
      expect(w.find('[data-testid="gs-ai-entry"]').exists()).toBe(true);
    },
  );

  it("asks the AI from the entry, renders the answer as text and Esc goes back to search first", async () => {
    vi.mocked(askNeoSleepAi).mockResolvedValue({ ok: true, answer: "<b>Use the guide</b>" });
    const w = mountPalette("admin");
    await typeTerm(w, "how to invite");
    await w.get('[data-testid="gs-ai-entry"]').trigger("click");
    await flushPromises();
    expect(askNeoSleepAi).toHaveBeenCalledWith("how to invite");
    const answer = w.get('[data-testid="gs-ai-answer"]');
    expect(answer.text()).toBe("<b>Use the guide</b>");
    expect(answer.find("b").exists()).toBe(false);

    await w.get('[role="dialog"]').trigger("keydown", { key: "Escape" });
    expect(w.find('[data-testid="gs-ai-panel"]').exists()).toBe(false);
    expect(w.emitted("update:open")).toBeUndefined();

    await w.get('[role="dialog"]').trigger("keydown", { key: "Escape" });
    expect(w.emitted("update:open")?.at(-1)).toEqual([false]);
  });

  it("keeps the question and shows the localized reason when the AI fails", async () => {
    vi.mocked(askNeoSleepAi).mockResolvedValue({ ok: false, reason: "rate_limited" });
    const w = mountPalette("admin");
    await typeTerm(w, "how to invite");
    await w.get('[data-testid="gs-input"]').trigger("keydown", { key: "Enter", metaKey: true });
    await flushPromises();
    expect(w.get('[data-testid="gs-ai-error"]').text()).toBe(en["ai.error.rate_limited"]);
    expect((w.get('[data-testid="gs-ai-question"]').element as HTMLTextAreaElement).value).toBe("how to invite");
  });

  it("@NEO-291 AC2 opens AI mode on Cmd+Enter for a rep too", async () => {
    vi.mocked(askNeoSleepAi).mockResolvedValue({ ok: true, answer: "ok" });
    const w = mountPalette("rep");
    await typeTerm(w, "how to invite");
    await w.get('[data-testid="gs-input"]').trigger("keydown", { key: "Enter", metaKey: true });
    await flushPromises();
    expect(askNeoSleepAi).toHaveBeenCalledWith("how to invite");
  });

  it("clears the term when it closes so the next open starts fresh", async () => {
    const w = mountPalette();
    await typeTerm(w, "ana");
    await w.setProps({ open: false });
    await w.setProps({ open: true });
    expect((w.get('[data-testid="gs-input"]').element as HTMLInputElement).value).toBe("");
  });

  describe("NEO-309 search polish", () => {
    beforeEach(() => localStorage.clear());

    it("@NEO-309 AC2 the empty palette shows the recents first, then at most 3 page shortcuts under Go to", async () => {
      localStorage.setItem(
        "neo.searchRecents.u1",
        JSON.stringify([{ key: "patient-p1", kind: "patient", id: "p1", label: "Ana Lopez", sublabel: "", pinned: false }]),
      );
      const w = mountPalette();
      const options = w.findAll('[role="option"]');
      expect(options[0]?.text()).toContain("Ana Lopez");
      expect(w.text()).toContain(en["search.recent"]);
      expect(w.text()).toContain(en["search.goTo"]);
      expect(options.length).toBeLessThanOrEqual(1 + 1 + 3);
      await options[0]?.trigger("click");
      expect(push).toHaveBeenCalledWith({ name: "patient-detail", params: { id: "p1" } });
    });

    it("@NEO-309 AC3 opening a result saves it once per name, Clear empties the list", async () => {
      const w = mountPalette();
      await typeTerm(w, "ana");
      await w.get('[data-testid="gs-option-patient-p1"]').trigger("click");
      const stored = JSON.parse(localStorage.getItem("neo.searchRecents.u1") ?? "[]") as { label: string }[];
      expect(stored.map((e) => e.label)).toEqual(["Ana Lopez"]);
      await w.setProps({ open: false });
      await w.setProps({ open: true });
      await w.get('[data-testid="gs-recent-clear"]').trigger("click");
      expect(localStorage.getItem("neo.searchRecents.u1")).toBeNull();
      expect(w.find('[data-testid="gs-recent-clear"]').exists()).toBe(false);
    });

    it("@NEO-309 AC4 the pin button pins a recent and unpins it again", async () => {
      localStorage.setItem(
        "neo.searchRecents.u1",
        JSON.stringify([{ key: "patient-p1", kind: "patient", id: "p1", label: "Ana Lopez", sublabel: "", pinned: false }]),
      );
      const w = mountPalette();
      const pin = w.get('[data-testid="gs-pin-patient-p1"]');
      await pin.trigger("click");
      expect(w.get('[data-testid="gs-pin-patient-p1"]').attributes("aria-pressed")).toBe("true");
      expect(push).not.toHaveBeenCalled();
      await w.get('[data-testid="gs-pin-patient-p1"]').trigger("click");
      expect(w.get('[data-testid="gs-pin-patient-p1"]').attributes("aria-pressed")).toBe("false");
    });

    it("@NEO-309 AC5 loading shows no text, only the busy glow", async () => {
      vi.mocked(apiFetch).mockReturnValue(new Promise(() => undefined));
      const w = mountPalette();
      await w.get('[data-testid="gs-input"]').setValue("ana");
      await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);
      expect(w.text()).not.toContain("Searching");
      expect(w.find('[data-testid="gs-status"]').exists()).toBe(false);
      expect(w.get(".gs-panel").classes()).toContain("gs-panel--busy");
    });

    it("@NEO-309 AC6 rows rise one after another, 28 ms apart (CORE-434)", () => {
      expect(paletteSource).toContain("calc(200ms + var(--i, 0) * 28ms)");
      expect(paletteSource).toMatch(/gs-rise 260ms/);
      const w = mountPalette();
      const second = w.findAll('[role="option"]')[1];
      expect(second?.attributes("style")).toContain("--i: 1");
    });

    it("@NEO-309 AC7 the X clears the text first and closes only when the input is empty", async () => {
      const w = mountPalette();
      await w.get('[data-testid="gs-input"]').setValue("ana");
      await w.get('[data-testid="gs-close"]').trigger("click");
      expect((w.get('[data-testid="gs-input"]').element as HTMLInputElement).value).toBe("");
      expect(w.emitted("update:open")).toBeUndefined();
      await w.get('[data-testid="gs-close"]').trigger("click");
      expect(w.emitted("update:open")?.at(-1)).toEqual([false]);
    });

    it("@NEO-309 AC8 nothing found shows a centred block with an Ask AI button", async () => {
      vi.mocked(apiFetch).mockImplementation(async (url) =>
        String(url).includes("/library/") ? reply(200, { items: [] }) : reply(200, { patients: [], practitioners: [], organizations: [] }),
      );
      const w = mountPalette();
      await typeTerm(w, "zzzz");
      const empty = w.get('[data-testid="gs-empty"]');
      expect(empty.text()).toContain("zzzz");
      expect(paletteSource).toMatch(/\.gs-empty \{[^}]*align-items: center/);
      await w.get('[data-testid="gs-empty-ai"]').trigger("click");
      await flushPromises();
      expect(askNeoSleepAi).toHaveBeenCalledWith("zzzz");
    });

    it("@CORE-434 AC1 nothing found shows Ask AI once, and Enter opens it", async () => {
      vi.mocked(apiFetch).mockImplementation(async (url) =>
        String(url).includes("/library/") ? reply(200, { items: [] }) : reply(200, { patients: [], practitioners: [], organizations: [] }),
      );
      vi.mocked(askNeoSleepAi).mockResolvedValue({ ok: true, answer: "ok" });
      const w = mountPalette();
      await typeTerm(w, "zzzz");
      expect(w.find('[data-testid="gs-ai-entry"]').exists()).toBe(false);
      expect(w.findAll('[data-testid="gs-empty-ai"]')).toHaveLength(1);
      await w.get('[data-testid="gs-input"]').trigger("keydown", { key: "Enter" });
      await flushPromises();
      expect(askNeoSleepAi).toHaveBeenCalledWith("zzzz");
    });

    it("@CORE-434 AC2 the Ask AI row is set apart with a divider and a tint", async () => {
      const w = mountPalette("admin");
      await typeTerm(w, "ana");
      expect(w.find('[data-testid="gs-ai-sep"]').exists()).toBe(true);
      expect(w.get('[data-testid="gs-ai-entry"]').classes()).toContain("gs-option--ai");
      expect(paletteSource).toMatch(/\.gs-option--ai \{[^}]*background: rgba\(var\(--v-theme-primary\), 0\.12\)/);
    });

    it("@CORE-434 AC3 height and rows animate, and reduced motion turns both off", () => {
      expect(paletteSource).toMatch(/\.gs-body \{[^}]*transition: height 440ms/);
      expect(paletteSource).toMatch(/<TransitionGroup name="gs-row">/);
      expect(paletteSource).toMatch(/prefers-reduced-motion: reduce\)[\s\S]*\.gs-body,[\s\S]*transition: none/);
    });

    it("@NEO-309 AC9 three glow levels: start, search and the full AI glow", async () => {
      vi.mocked(askNeoSleepAi).mockResolvedValue({ ok: true, answer: "ok" });
      const w = mountPalette();
      expect(w.get(".gs-panel").classes()).toContain("gs-panel--start");
      await typeTerm(w, "ana");
      expect(w.get(".gs-panel").classes()).toContain("gs-panel--search");
      await w.get('[data-testid="gs-ai-entry"]').trigger("click");
      await flushPromises();
      expect(w.get(".gs-panel").classes()).toContain("gs-panel--ai");
      expect(paletteSource).toMatch(/\.gs-panel--ai \{[^}]*--gs-op: 1;/);
    });
  });

  describe("phone sheet", () => {
    const original = window.innerWidth;
    beforeEach(() => {
      window.innerWidth = 375;
    });
    afterEach(() => {
      window.innerWidth = original;
    });

    it("@CORE-351 AC4 the sheet follows the finger on the grabber and closes past the threshold", async () => {
      const w = mountPalette();
      const grab = w.get(".gs-grabber");
      const panel = w.get(".gs-panel");
      await grab.trigger("pointerdown", { clientY: 100, pointerId: 1 });
      await grab.trigger("pointermove", { clientY: 140, pointerId: 1 });
      expect((panel.element as HTMLElement).style.transform).toBe("translateY(40px)");
      await grab.trigger("pointerup", { clientY: 220, pointerId: 1 });
      expect(w.emitted("update:open")?.at(-1)).toEqual([false]);
    });

    it("@CORE-351 AC4 a short drag snaps the sheet back and keeps it open", async () => {
      const w = mountPalette();
      const grab = w.get(".gs-grabber");
      await grab.trigger("pointerdown", { clientY: 100, pointerId: 1 });
      await grab.trigger("pointermove", { clientY: 130, pointerId: 1 });
      await grab.trigger("pointerup", { clientY: 130, pointerId: 1 });
      expect((w.get(".gs-panel").element as HTMLElement).style.transform).toBe("");
      expect(w.emitted("update:open")).toBeUndefined();
    });

    it("@CORE-351 AC4 the sheet never moves up past its resting place", async () => {
      const w = mountPalette();
      const grab = w.get(".gs-grabber");
      await grab.trigger("pointerdown", { clientY: 100, pointerId: 1 });
      await grab.trigger("pointermove", { clientY: 60, pointerId: 1 });
      expect((w.get(".gs-panel").element as HTMLElement).style.transform).toBe("translateY(0px)");
    });
  });
});

describe("GlobalSearchPalette richer rows (CORE-418)", () => {
  const rich = {
    patients: [
      { id: "p1", label: "Ana Lopez", sublabel: "G47.3", region: "MX", gender: "female", age: 54, docs: { done: 2, total: 3 }, diagnosis: "G47.3" },
      { id: "p2", label: "Beto Cruz", sublabel: "", region: "MX", gender: "male", age: 41, docs: null, diagnosis: null },
    ],
    practitioners: [{ id: "d1", label: "Dr Ruiz", sublabel: "", region: "MX", specialty: "neurologist", institution: "Clinica Norte" }],
    organizations: [],
  };
  const items = { items: [{ id: "polisomnografia", titleKey: null, title: "Polisomnografía guía", subtitleKey: null }, { id: "cpap", titleKey: null, title: "CPAP care", subtitleKey: null }] };

  function route(url: string): Response {
    return url.includes("/library/items") ? reply(200, items) : reply(200, rich);
  }
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(apiFetch).mockImplementation(async (url) => route(String(url)));
  });

  it("@CORE-418 AC1 a patient row shows gender and age, and the diagnosis only when the API sent it", async () => {
    const w = mountPalette("rep");
    await typeTerm(w, "an");
    const a = w.get('[data-testid="gs-option-patient-p1"]').text();
    expect(a).toContain("F · 54 y");
    expect(a).toContain("G47.3");
    const b = w.get('[data-testid="gs-option-patient-p2"]').text();
    expect(b).toContain("M · 41 y");
    expect(b).not.toMatch(/G\d/);
  });

  it("@CORE-418 AC3 the documents badge reads done/total on desktop and is hidden on a phone", async () => {
    const w = mountPalette();
    await typeTerm(w, "an");
    expect(w.get('[data-testid="gs-docs-patient-p1"]').text()).toContain("2/3");
    expect(w.find('[data-testid="gs-docs-patient-p2"]').exists()).toBe(false);
    w.unmount();
    const original = window.innerWidth;
    try {
      window.innerWidth = 375;
      const p = mountPalette();
      await typeTerm(p, "an");
      expect(p.find('[data-testid="gs-docs-patient-p1"]').exists()).toBe(false);
      expect(p.find('[data-testid="gs-option-patient-p1"]').exists()).toBe(true);
    } finally {
      window.innerWidth = original;
    }
  });

  it("@CORE-418 AC4 a doctor row shows the specialty icon, the specialty and the institution", async () => {
    const w = mountPalette();
    await typeTerm(w, "ru");
    const row = w.get('[data-testid="gs-option-practitioner-d1"]');
    expect(row.text()).toContain("Clinica Norte");
    expect(row.text().toLowerCase()).toContain("neurologist");
  });

  it("@CORE-418 AC5 a Resources group matches library titles without diacritics and opens Resources", async () => {
    const w = mountPalette();
    await typeTerm(w, "polisomnografia");
    const row = w.get('[data-testid="gs-option-resource-polisomnografia"]');
    expect(w.find('[data-testid="gs-option-resource-cpap"]').exists()).toBe(false);
    await row.trigger("click");
    expect(push).toHaveBeenCalledWith({ name: "resources" });
    const bodies = vi.mocked(apiFetch).mock.calls.map((c) => JSON.stringify(c[1] ?? {}) + String(c[0]));
    expect(bodies.filter((b) => b.includes("/library/items")).every((b) => !b.includes("polisomnografia"))).toBe(true);
  });

  it("@CORE-418 AC6 the empty box lists quick actions, and recents after a record was opened", async () => {
    const w = mountPalette();
    expect(w.find('[data-testid="gs-group-recent"]').exists()).toBe(false);
    expect(w.find('[data-testid="gs-action-new-patient"]').exists()).toBe(true);
    await w.get('[data-testid="gs-action-new-patient"]').trigger("click");
    expect(push).toHaveBeenCalledWith({ name: "patients", query: { new: "1" } });
    w.unmount();
    const x = mountPalette();
    await typeTerm(x, "an");
    await x.get('[data-testid="gs-option-patient-p1"]').trigger("click");
    x.unmount();
    const y = mountPalette();
    await flushPromises();
    expect(y.get('[data-testid="gs-option-patient-p1"]').text()).toContain("Ana Lopez");
  });
});

describe("GlobalSearchPalette on a phone: field under the thumb (CORE-557)", () => {
  const original = window.innerWidth;
  beforeEach(() => {
    localStorage.clear();
    window.innerWidth = 375;
  });
  afterEach(() => {
    window.innerWidth = original;
    vi.unstubAllGlobals();
  });
  const css = paletteSource.slice(paletteSource.indexOf("<style"));
  const optionIds = (w: VueWrapper): string[] => w.findAll('[role="option"]').map((o) => o.attributes("data-testid") ?? "");

  it("@CORE-557 AC1 the field is stacked at the bottom with the close button outside its box", () => {
    const w = mountPalette();
    expect(css).toMatch(/\.gs-root--phone \.gs-search \{[^}]*flex-direction: column-reverse/);
    expect(w.get(".gs-box").find('[data-testid="gs-input"]').exists()).toBe(true);
    expect(w.get(".gs-box").find('[data-testid="gs-close"]').exists()).toBe(false);
  });

  it("@CORE-557 AC2 the first patient is nearest the field and Ask AI is farthest", async () => {
    const w = mountPalette();
    await typeTerm(w, "ana");
    const ids = optionIds(w);
    expect(ids[0]).toBe("gs-ai-entry");
    expect(ids.at(-1)).toBe("gs-option-patient-p1");
  });

  it("@CORE-557 AC3 quick actions are pills outside the list and open their page", async () => {
    const w = mountPalette();
    const pill = w.get('.gs-pills [data-testid="gs-action-book-appointment"]');
    expect(w.find('[role="listbox"] [data-testid="gs-action-book-appointment"]').exists()).toBe(false);
    await pill.trigger("click");
    expect(push).toHaveBeenCalledWith({ name: "calendar" });
  });

  it("@CORE-557 AC4 the phone field has a ring that keeps turning while busy", () => {
    expect(css).toMatch(/\.gs-root--phone \.gs-box::before,\s*\.gs-root--phone \.gs-ai::before \{[^}]*conic-gradient/);
    expect(css).toMatch(/\.gs-root--phone \.gs-panel--busy \.gs-box::before,\s*\.gs-root--phone \.gs-panel--busy \.gs-ai::before \{[^}]*infinite/);
  });

  it("@CORE-557 AC5 the panel follows the visible area above the keyboard", async () => {
    const viewport = Object.assign(new EventTarget(), { height: 700, offsetTop: 0 });
    vi.stubGlobal("visualViewport", viewport);
    const w = mountPalette();
    await flushPromises();
    viewport.height = 420;
    viewport.dispatchEvent(new Event("resize"));
    await flushPromises();
    const style = (w.get(".gs-panel").element as HTMLElement).style;
    expect(style.height).toBe("420px");
    expect(style.top).toBe("0px");
  });

  it("@CORE-557 AC2 the list stays at the field when the keyboard changes the height", async () => {
    const viewport = Object.assign(new EventTarget(), { height: 700, offsetTop: 0 });
    vi.stubGlobal("visualViewport", viewport);
    const w = mountPalette();
    await typeTerm(w, "ana");
    const scroller = w.get(".gs-body-scroll").element;
    Object.defineProperty(scroller, "scrollHeight", { value: 900, configurable: true });
    scroller.scrollTop = 0;
    viewport.height = 420;
    viewport.dispatchEvent(new Event("resize"));
    await flushPromises();
    expect(scroller.scrollTop).toBe(900);
  });

  it("@CORE-557 AC2 the arrows start at the row next to the field", async () => {
    const w = mountPalette();
    await typeTerm(w, "ana");
    await w.get('[data-testid="gs-input"]').trigger("keydown", { key: "ArrowDown" });
    expect(w.get('[data-testid="gs-option-patient-p1"]').classes()).toContain("gs-option--active");
  });

  it("@CORE-557 AC6 desktop keeps the old order, action rows and no pills", async () => {
    window.innerWidth = 1280;
    const w = mountPalette();
    expect(w.find(".gs-pills").exists()).toBe(false);
    expect(w.find('[role="listbox"] [data-testid="gs-action-book-appointment"]').exists()).toBe(true);
    await typeTerm(w, "ana");
    expect(optionIds(w)[0]).toBe("gs-option-patient-p1");
    expect(optionIds(w).at(-1)).toBe("gs-ai-entry");
  });
});

describe("GlobalSearchPalette on a phone: round 2 (CORE-664)", () => {
  const original = window.innerWidth;
  beforeEach(() => {
    localStorage.clear();
    window.innerWidth = 375;
  });
  afterEach(() => {
    window.innerWidth = original;
  });
  const css = paletteSource.slice(paletteSource.indexOf("<style"));

  it("@CORE-664 AC1 at rest the field is neutral, the ring and glow come only with a running search", () => {
    const rest = css.match(/\.gs-root--phone \.gs-box \{[^}]*\}/)?.[0] ?? "";
    expect(rest).not.toMatch(/conic-gradient|box-shadow/);
    expect(rest).toMatch(/border: 2px solid rgba\(var\(--v-theme-on-surface\)/);
    expect(css).toMatch(/\.gs-root--phone \.gs-box::before,\s*\.gs-root--phone \.gs-box::after,\s*\.gs-root--phone \.gs-ai::before,\s*\.gs-root--phone \.gs-ai::after \{[^}]*opacity: 0/);
    expect(css).toMatch(/\.gs-root--phone \.gs-panel--busy \.gs-box::before,\s*\.gs-root--phone \.gs-panel--busy \.gs-box::after,\s*\.gs-root--phone \.gs-panel--busy \.gs-ai::before,\s*\.gs-root--phone \.gs-panel--busy \.gs-ai::after \{[^}]*opacity: 1/);
  });

  it("@CORE-664 AC1 the busy class is on while results load and off at rest", async () => {
    let finish: (r: Response) => void = () => undefined;
    vi.mocked(apiFetch).mockImplementation(
      (url) => new Promise<Response>((resolve) => (String(url).includes("/library/") ? resolve(reply(200, { items: [] })) : (finish = resolve))),
    );
    const w = mountPalette();
    expect(w.get(".gs-panel").classes()).not.toContain("gs-panel--busy");
    await w.get('[data-testid="gs-input"]').setValue("ana");
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);
    expect(w.get(".gs-panel").classes()).toContain("gs-panel--busy");
    finish(reply(200, groups));
    await flushPromises();
    expect(w.get(".gs-panel").classes()).not.toContain("gs-panel--busy");
  });

  it("@CORE-664 AC8 the Ask AI panel glows while the answer loads and is calm before and after", async () => {
    let done: (r: { ok: true; answer: string }) => void = () => undefined;
    vi.mocked(askNeoSleepAi).mockImplementation(() => new Promise((resolve) => (done = resolve)));
    const w = mountPalette("admin");
    await typeTerm(w, "ana");
    await w.get('[data-testid="gs-ai-entry"]').trigger("click");
    await flushPromises();
    expect(w.get(".gs-panel").classes()).toContain("gs-panel--busy");
    done({ ok: true, answer: "ok" });
    await flushPromises();
    expect(w.get(".gs-panel").classes()).not.toContain("gs-panel--busy");
    expect(css).toMatch(/\.gs-root--phone \.gs-panel--busy \.gs-ai::before,\s*\.gs-root--phone \.gs-panel--busy \.gs-ai::after/);
  });

  it("@CORE-664 AC2 every group header carries its count and sticks", async () => {
    const w = mountPalette();
    await typeTerm(w, "ana");
    expect(w.get('[data-testid="gs-group-count-patient"]').text()).toBe("1");
    expect(css).toMatch(/\.gs-root--phone \.gs-group \{[^}]*position: sticky/);
  });

  it("@CORE-664 AC3 the last 5 searches are listed when idle and a tap fills the field", async () => {
    const w = mountPalette();
    for (const term of ["aaa", "bbb", "ccc", "ddd", "eee", "fff"]) {
      await typeTerm(w, term);
      await w.get('[data-testid="gs-option-patient-p1"]').trigger("click");
      push.mockReset();
      await w.setProps({ open: false });
      await w.setProps({ open: true });
    }
    const rows = w.findAll('[data-testid^="gs-option-term-"]');
    expect(rows.map((r) => r.text())).toEqual(["fff", "eee", "ddd", "ccc", "bbb"].reverse());
    await rows.find((r) => r.text() === "ddd")!.trigger("click");
    expect((w.get('[data-testid="gs-input"]').element as HTMLInputElement).value).toBe("ddd");
  });

  it("@CORE-664 AC4 chips filter the results to one type and a second tap shows all", async () => {
    const w = mountPalette();
    await typeTerm(w, "ana");
    expect(w.get('[data-testid="gs-chips"]').findAll("button")).toHaveLength(3);
    await w.get('[data-testid="gs-chip-practitioner"]').trigger("click");
    const ids = w.findAll('[role="option"]').map((o) => o.attributes("data-testid"));
    expect(ids).toContain("gs-option-practitioner-d1");
    expect(ids).not.toContain("gs-option-patient-p1");
    await w.get('[data-testid="gs-chip-practitioner"]').trigger("click");
    expect(w.findAll('[role="option"]').map((o) => o.attributes("data-testid"))).toContain("gs-option-patient-p1");
  });

  it("@CORE-664 AC3 a search that opened nothing is not kept and the list can be cleared", async () => {
    const w = mountPalette();
    await typeTerm(w, "zzz");
    await w.get('[data-testid="gs-option-patient-p1"]').trigger("click");
    await typeTerm(w, "half");
    await w.setProps({ open: false });
    await w.setProps({ open: true });
    expect(w.findAll('[data-testid^="gs-option-term-"]').map((r) => r.text())).toEqual(["zzz"]);
    await w.get('[data-testid="gs-term-clear"]').trigger("click");
    expect(w.find('[data-testid^="gs-option-term-"]').exists()).toBe(false);
  });

  it("@CORE-664 AC4 a filter whose chip is gone never leaves an empty list", async () => {
    const w = mountPalette();
    await typeTerm(w, "ana");
    await w.get('[data-testid="gs-chip-patient"]').trigger("click");
    vi.mocked(apiFetch).mockImplementation(async (url) =>
      String(url).includes("/library/") ? reply(200, { items: [] }) : reply(200, { ...groups, patients: [], organizations: [] }),
    );
    await typeTerm(w, "ruiz");
    expect(w.find('[data-testid="gs-chips"]').exists()).toBe(false);
    expect(w.find('[data-testid="gs-option-practitioner-d1"]').exists()).toBe(true);
  });

  it("@CORE-664 AC5 the typed text is marked inside the name, ignoring case and accents", async () => {
    const w = mountPalette();
    await typeTerm(w, "LOP");
    expect(w.get('[data-testid="gs-option-patient-p1"] mark').text()).toBe("Lop");
    await typeTerm(w, "ruíz");
    expect(w.get('[data-testid="gs-option-practitioner-d1"] mark').text()).toBe("Ruiz");
  });

  it("@CORE-664 AC7 the Ask AI frame has air to the card edge and the dragged sheet fades", async () => {
    expect(css).toMatch(/\.gs-root--phone \.gs-body-content \{\s*padding: 16px 16px 16px/);
    expect(css).toMatch(/\.gs-root--phone \.gs-option--ai \{\s*margin: 4px 0/);
    const w = mountPalette();
    const grabber = w.get(".gs-grabber");
    await grabber.trigger("pointerdown", { clientY: 100, pointerId: 1 });
    await grabber.trigger("pointermove", { clientY: 190, pointerId: 1 });
    const style = (w.get(".gs-panel").element as HTMLElement).style;
    expect(Number(style.opacity)).toBeLessThan(1);
    expect(Number(style.opacity)).toBeGreaterThan(0.3);
  });

  it("@CORE-664 AC6 desktop shows no chips, counts, recent searches or marks", async () => {
    window.innerWidth = 1280;
    const w = mountPalette();
    await typeTerm(w, "ana");
    expect(w.find('[data-testid="gs-chips"]').exists()).toBe(false);
    expect(w.find('[data-testid^="gs-group-count-"]').exists()).toBe(false);
    expect(w.find("mark").exists()).toBe(false);
    expect(w.find('[data-testid="gs-group-term"]').exists()).toBe(false);
  });
});
