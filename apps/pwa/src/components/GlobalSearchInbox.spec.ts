import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createI18n } from "vue-i18n";
import { ref } from "vue";
import en from "@i18n/en.json";
import pl from "@i18n/pl.json";
import mx from "@i18n/mx.json";

const push = vi.fn();
vi.mock("vue-router", () => ({ useRouter: () => ({ push }) }));
vi.mock("../composables/useApi", async (orig) => ({
  ...(await orig<typeof import("../composables/useApi")>()),
  apiFetch: vi.fn(),
}));
vi.mock("../utils/scanUpload", () => ({ putScanFile: vi.fn(async () => undefined) }));
vi.mock("../composables/useVisibleNavRoutes", () => ({
  useVisibleNavRoutes: () => ({ visibleNavItems: ref([{ path: "/patients", name: "patients", label: "Patients" }]) }),
}));

import { apiFetch } from "../composables/useApi";
import { useAuthStore } from "../stores/auth";
import { useDocumentInbox } from "../composables/useDocumentInbox";
import GlobalSearch from "./GlobalSearch.vue";

/**
 * CORE-484 file inbox in the global search. Story: docs/stories/core-484-global-search-file-inbox.md.
 * The API side is proven against a real database in apps/api/src/routes/documentInbox.spec.ts;
 * the real-browser path is apps/pwa/e2e/document-inbox.spec.ts.
 */
function reply(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const PROPOSALS = {
  documentId: "doc-1",
  filename: "Jan_Kowalski_wyniki.pdf",
  candidates: [{ id: "p1", label: "Jan Kowalski", hits: 2 }],
  leaderId: "p1",
  suggestedName: "Jan Kowalski",
};

function api(overrides: Record<string, () => Response> = {}) {
  vi.mocked(apiFetch).mockImplementation(async (url, init) => {
    const key = `${(init as RequestInit | undefined)?.method ?? "GET"} ${String(url)}`;
    if (overrides[key]) return overrides[key]();
    if (key === "POST /api/v1/document-inbox") return reply(201, { id: "doc-1", upload: { signedUrl: "https://storage.test/u" } });
    if (key === "POST /api/v1/document-inbox/doc-1/uploaded") return reply(204);
    if (key === "GET /api/v1/document-inbox/doc-1/proposals") return reply(200, PROPOSALS);
    if (key === "GET /api/v1/document-inbox") return reply(200, []);
    if (key === "POST /api/v1/document-inbox/doc-1/attach") return reply(200, { documentId: "f1", patientId: "p1" });
    return reply(200, { patients: [], practitioners: [], organizations: [] });
  });
}

const pdf = () => new File(["%PDF"], "Jan_Kowalski_wyniki.pdf", { type: "application/pdf" });

function dropFile(file: File): void {
  const event = new Event("drop", { cancelable: true });
  Object.assign(event, { dataTransfer: { types: ["Files"], files: [file], items: [] } });
  window.dispatchEvent(event);
}

let wrapper: VueWrapper | undefined;

function mountApp(role = "doctor", locale: "en" | "pl" | "mx" = "en") {
  const pinia = createPinia();
  setActivePinia(pinia);
  useAuthStore().$patch({ user: { id: "u1", role } as never });
  const i18n = createI18n({ legacy: false, locale, messages: { en: en as never, pl: pl as never, mx: mx as never }, missingWarn: false });
  wrapper = mount(GlobalSearch, { global: { plugins: [pinia, i18n], stubs: { teleport: true } }, attachTo: document.body });
  return wrapper;
}

beforeEach(() => {
  push.mockReset();
  vi.mocked(apiFetch).mockReset();
  useDocumentInbox().reset();
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
});

describe("global search file inbox (CORE-484)", () => {
  it("@CORE-484 AC1 a file dropped anywhere opens the search with the proposals, and Esc leaves it waiting, not stored twice", async () => {
    api();
    const w = mountApp();
    expect(w.find('[data-testid="gs-inbox"]').exists()).toBe(false);

    dropFile(pdf());
    await flushPromises();

    expect(w.find('[data-testid="gs-search"]').exists()).toBe(true);
    expect(w.get('[data-testid="gs-inbox"]').text()).toContain("Jan_Kowalski_wyniki.pdf");
    expect(w.get('[data-testid="gs-inbox-attach"]').text()).toBe("Attach to Jan Kowalski");
    expect(w.get('[data-testid="gs-inbox-create"]').text()).toBe("Create patient Jan Kowalski");

    // Closing keeps the file in the pending list; only the explicit "Delete file" removes it.
    await w.get('[role="dialog"]').trigger("keydown", { key: "Escape" });
    await flushPromises();
    expect(vi.mocked(apiFetch).mock.calls.some(([, init]) => (init as RequestInit | undefined)?.method === "DELETE")).toBe(false);
  });

  it("@CORE-484 AC1 a rep gets no drop zone, and a dragged text selection is ignored", async () => {
    api();
    const w = mountApp("rep");
    dropFile(pdf());
    await flushPromises();
    expect(w.find('[data-testid="gs-search"]').exists()).toBe(false);
    expect(vi.mocked(apiFetch)).not.toHaveBeenCalled();

    w.unmount();
    wrapper = undefined;
    const doctor = mountApp("doctor");
    const textDrag = new Event("drop", { cancelable: true });
    Object.assign(textDrag, { dataTransfer: { types: ["text/plain"], files: [], items: [] } });
    window.dispatchEvent(textDrag);
    await flushPromises();
    expect(doctor.find('[data-testid="gs-search"]').exists()).toBe(false);
  });

  it("@CORE-484 AC2 the + button in the search box gives the same file chip and proposals as a drop", async () => {
    api();
    const w = mountApp();
    await w.get('[data-testid="gs-trigger"]').trigger("click");
    await flushPromises();

    const input = w.get<HTMLInputElement>('[data-testid="gs-file"]');
    Object.defineProperty(input.element, "files", { value: [pdf()], configurable: true });
    await input.trigger("change");
    await flushPromises();

    expect(w.get('[data-testid="gs-inbox-attach"]').text()).toBe("Attach to Jan Kowalski");
    expect(w.find('[data-testid="gs-inbox-create"]').exists()).toBe(true);
  });

  it("@CORE-484 AC2 a file type we do not accept is refused with a message and nothing is uploaded", async () => {
    api();
    const w = mountApp();
    await w.get('[data-testid="gs-trigger"]').trigger("click");
    await flushPromises();

    const input = w.get<HTMLInputElement>('[data-testid="gs-file"]');
    Object.defineProperty(input.element, "files", { value: [new File(["x"], "a.exe", { type: "application/x-msdownload" })], configurable: true });
    await input.trigger("change");
    await flushPromises();

    expect(w.get('[data-testid="gs-inbox-rejected"]').text()).toBe("Only PDF, JPG, PNG and HEIC files are accepted.");
    expect(vi.mocked(apiFetch).mock.calls.some(([url, init]) => String(url) === "/api/v1/document-inbox" && (init as RequestInit | undefined)?.method === "POST")).toBe(false);
  });

  it("@CORE-484 AC3 approving attaches the file to the chosen patient", async () => {
    api();
    const w = mountApp();
    dropFile(pdf());
    await flushPromises();
    await w.get('[data-testid="gs-inbox-attach"]').trigger("click");
    await flushPromises();

    const attach = vi.mocked(apiFetch).mock.calls.find(([url]) => String(url).endsWith("/attach"));
    expect(JSON.parse(String((attach?.[1] as RequestInit).body))).toEqual({ patientId: "p1" });
    expect(w.find('[data-testid="gs-inbox"]').exists()).toBe(false);
  });

  it("@CORE-484 AC5 create patient opens the patient form with the name from the file", async () => {
    api();
    const w = mountApp();
    dropFile(pdf());
    await flushPromises();
    await w.get('[data-testid="gs-inbox-create"]').trigger("click");
    await flushPromises();

    expect(push).toHaveBeenCalledWith({ name: "patients", query: { new: "1", inbox: "doc-1", name: "Jan Kowalski" } });
  });

  it("@CORE-484 AC6 the pending list shows each waiting file with its deletion date", async () => {
    api({ "GET /api/v1/document-inbox": () => reply(200, [{ id: "doc-9", filename: "old.pdf", mimeType: "application/pdf", sizeBytes: 5, expiresAt: "2026-12-20T10:00:00.000Z" }]) });
    const w = mountApp();
    await w.get('[data-testid="gs-trigger"]').trigger("click");
    await flushPromises();

    const row = w.get('[data-testid="gs-inbox-waiting-item"]');
    expect(row.text()).toContain("old.pdf");
    expect(row.text()).toContain("deleted on");
  });

  it("@CORE-484 AC12 the same flow reads in Polish and Mexican Spanish, and every key exists in all three languages", async () => {
    api();
    const w = mountApp("doctor", "pl");
    dropFile(pdf());
    await flushPromises();
    expect(w.get('[data-testid="gs-inbox-attach"]').text()).toBe("Dołącz do pacjenta Jan Kowalski");
    expect(w.get('[data-testid="gs-inbox-create"]').text()).toBe("Utwórz pacjenta Jan Kowalski");
    w.unmount();
    wrapper = undefined;

    useDocumentInbox().reset();
    const w2 = mountApp("doctor", "mx");
    dropFile(pdf());
    await flushPromises();
    expect(w2.get('[data-testid="gs-inbox-attach"]').text()).toBe("Adjuntar a Jan Kowalski");
    expect(w2.get('[data-testid="gs-inbox-create"]').text()).toBe("Crear paciente Jan Kowalski");

    const keys = Object.keys(en).filter((k) => k.startsWith("search.inbox."));
    expect(keys.length).toBeGreaterThan(10);
    for (const k of keys) {
      expect(k in pl, `pl ${k}`).toBe(true);
      expect(k in mx, `mx ${k}`).toBe(true);
    }
  });
});
