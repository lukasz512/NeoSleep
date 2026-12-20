import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createI18n } from "vue-i18n";
import { createVuetify } from "vuetify";
import * as vuetifyComponents from "vuetify/components";
import * as vuetifyDirectives from "vuetify/directives";
import en from "@i18n/en.json";

const push = vi.fn();
vi.mock("vue-router", () => ({ useRouter: () => ({ push }) }));
vi.mock("../composables/useApi", async (orig) => ({
  ...(await orig<typeof import("../composables/useApi")>()),
  apiFetch: vi.fn(),
}));
vi.mock("../utils/scanUpload", () => ({ putScanFile: vi.fn(async () => undefined) }));

import { apiFetch } from "../composables/useApi";
import { useDocumentInbox } from "../composables/useDocumentInbox";
import InboxView from "./InboxView.vue";

/** CORE-512 Inbox view. Story: docs/stories/core-512-document-inbox-view.md. API proof: apps/api/src/routes/documentInbox.spec.ts. */
function reply(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const DAY = 86_400_000;
const WAITING = [
  { id: "doc-late", filename: "later.pdf", mimeType: "application/pdf", sizeBytes: 5, expiresAt: new Date(Date.now() + 6 * DAY).toISOString() },
  { id: "doc-soon", filename: "soon.pdf", mimeType: "application/pdf", sizeBytes: 5, expiresAt: new Date(Date.now() + 3_600_000).toISOString() },
];
const PROPOSALS = { documentId: "doc-soon", filename: "soon.pdf", candidates: [], leaderId: null, suggestedName: "" };
const HITS = [
  { id: "p1", label: "Ana Smith", birthDate: "1980-05-01" },
  { id: "p2", label: "Ana Smith", birthDate: "1991-02-03" },
];

function api() {
  vi.mocked(apiFetch).mockImplementation(async (url, init) => {
    const method = (init as RequestInit | undefined)?.method ?? "GET";
    const u = String(url);
    if (method === "GET" && u === "/api/v1/document-inbox") return reply(200, WAITING);
    if (method === "GET" && u.endsWith("/proposals")) return reply(200, PROPOSALS);
    if (method === "POST" && u === "/api/v1/document-inbox/patient-search") return reply(200, HITS);
    if (method === "POST" && u.endsWith("/attach")) return reply(200, { documentId: "f1", patientId: "p1" });
    return reply(200, {});
  });
}

let wrapper: VueWrapper | undefined;
async function mountView(): Promise<VueWrapper> {
  setActivePinia(createPinia());
  const i18n = createI18n({ legacy: false, locale: "en", messages: { en: en as never } });
  const vuetify = createVuetify({ components: vuetifyComponents, directives: vuetifyDirectives });
  wrapper = mount(InboxView, { global: { plugins: [i18n, vuetify] }, attachTo: document.body });
  await flushPromises();
  return wrapper;
}

async function openFirstAndSearch(w: VueWrapper, birthDate?: string): Promise<void> {
  await w.findAll('[data-testid="inbox-item"] button.inbox-view__row')[0]!.trigger("click");
  await flushPromises();
  await w.get('[data-testid="inbox-search"] input').setValue("ana");
  if (birthDate) await w.get('[data-testid="inbox-birthdate"] input').setValue(birthDate);
  await new Promise((r) => setTimeout(r, 300));
  await flushPromises();
}

beforeEach(() => {
  push.mockReset();
  vi.mocked(apiFetch).mockReset();
  useDocumentInbox().waiting.value = [];
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
});

describe("Inbox view (CORE-512)", () => {
  it("@CORE-512 AC1 every waiting file shows its deletion date, soonest first, urgent when a day is left, also while a search text is typed", async () => {
    api();
    const w = await mountView();

    const rows = w.findAll('[data-testid="inbox-item"]');
    expect(rows.map((r) => r.text())).toEqual([expect.stringContaining("soon.pdf"), expect.stringContaining("later.pdf")]);
    const dues = w.findAll('[data-testid="inbox-due"]');
    expect(dues).toHaveLength(2);
    for (const d of dues) expect(d.text()).toContain("Deleted on");
    expect(dues[0]!.classes()).toContain("inbox-view__due--urgent");
    expect(dues[1]!.classes()).not.toContain("inbox-view__due--urgent");

    await openFirstAndSearch(w);
    expect(w.findAll('[data-testid="inbox-due"]')).toHaveLength(2);
  });

  it("@CORE-512 AC2 choosing a patient shows file, name and birth date, and nothing is attached until the user confirms", async () => {
    api();
    const w = await mountView();
    await openFirstAndSearch(w);

    const hits = w.findAll('[data-testid="inbox-hit"]');
    expect(hits).toHaveLength(2);
    expect(hits[0]!.text()).toContain("born");
    await hits[1]!.trigger("click");

    const confirm = w.get('[data-testid="inbox-confirm"]');
    expect(confirm.text()).toContain("soon.pdf");
    expect(confirm.text()).toContain("Ana Smith");
    expect(confirm.text()).toContain("born");
    const attachCalls = () => vi.mocked(apiFetch).mock.calls.filter(([u]) => String(u).endsWith("/attach"));
    expect(attachCalls()).toHaveLength(0);

    // "Choose another patient" goes back without attaching.
    await w.findAll('[data-testid="inbox-assign"] button').find((b) => b.text() === "Choose another patient")!.trigger("click");
    expect(w.find('[data-testid="inbox-confirm"]').exists()).toBe(false);
    expect(attachCalls()).toHaveLength(0);

    await w.findAll('[data-testid="inbox-hit"]')[1]!.trigger("click");
    await w.get('[data-testid="inbox-attach"]').trigger("click");
    await flushPromises();
    expect(attachCalls()).toHaveLength(1);
    expect(JSON.parse(String((attachCalls()[0]![1] as RequestInit).body))).toEqual({ patientId: "p2" });
  });

  it("@CORE-512 AC3 the search sends the name and the optional birth date, never an ID number, and waits for 2 letters", async () => {
    api();
    const w = await mountView();
    await openFirstAndSearch(w, "1980-05-01");

    const searches = vi.mocked(apiFetch).mock.calls.filter(([u]) => String(u).includes("patient-search"));
    expect(searches.length).toBeGreaterThan(0);
    const [url, init] = searches.at(-1)!;
    // @CORE-546 AC1: the name and birth date travel in the POST body, never in the URL.
    expect(String(url)).toBe("/api/v1/document-inbox/patient-search");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ q: "ana", birthDate: "1980-05-01" });

    vi.mocked(apiFetch).mockClear();
    await w.get('[data-testid="inbox-search"] input').setValue("a");
    await new Promise((r) => setTimeout(r, 300));
    expect(vi.mocked(apiFetch).mock.calls.some(([u]) => String(u).includes("patient-search"))).toBe(false);
  });

  it("@CORE-512 AC4 several files picked at once are all stored, and a seventh is refused with the count message", async () => {
    api();
    const w = await mountView();
    const input = w.get<HTMLInputElement>('[data-testid="inbox-file"]');
    const pdfs = (n: number) => Array.from({ length: n }, (_, i) => new File(["%PDF"], `f${i}.pdf`, { type: "application/pdf" }));
    const posts = () => vi.mocked(apiFetch).mock.calls.filter(([u, init]) => String(u) === "/api/v1/document-inbox" && (init as RequestInit | undefined)?.method === "POST");

    Object.defineProperty(input.element, "files", { value: pdfs(2), configurable: true });
    await input.trigger("change");
    await flushPromises();
    expect(posts()).toHaveLength(2);

    vi.mocked(apiFetch).mockClear();
    Object.defineProperty(input.element, "files", { value: pdfs(7), configurable: true });
    await input.trigger("change");
    await flushPromises();
    expect(posts()).toHaveLength(0);
    expect(w.get('[data-testid="inbox-rejected"]').text()).toBe("You can add up to 5 files at once.");
  });

  it("@CORE-512 AC1 an empty inbox says so", async () => {
    vi.mocked(apiFetch).mockImplementation(async () => reply(200, []));
    const w = await mountView();
    expect(w.get('[data-testid="inbox-empty"]').text()).toContain("No files are waiting");
  });
});
