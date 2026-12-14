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
import { useNotifications } from "../composables/useNotifications";
import GlobalSearch from "./GlobalSearch.vue";

/**
 * CORE-484 / CORE-512: the global search only SEARCHES. A drop anywhere stores the files and shows a
 * toast with a link to the Inbox view; the palette shows one shortcut line when files wait.
 * Story: docs/stories/core-512-document-inbox-view.md. The API side is proven against a real database in
 * apps/api/src/routes/documentInbox.spec.ts; the real-browser path is apps/pwa/e2e/document-inbox.spec.ts.
 */
function reply(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const WAITING = [{ id: "doc-9", filename: "old.pdf", mimeType: "application/pdf", sizeBytes: 5, expiresAt: "2026-12-20T10:00:00.000Z" }];

function api(waiting: unknown[] = []) {
  let n = 0;
  vi.mocked(apiFetch).mockImplementation(async (url, init) => {
    const key = `${(init as RequestInit | undefined)?.method ?? "GET"} ${String(url)}`;
    if (key === "POST /api/v1/document-inbox") {
      n += 1;
      return reply(201, { id: `doc-${n}`, upload: { signedUrl: "https://storage.test/u" } });
    }
    if (key.endsWith("/uploaded")) return reply(204);
    if (key === "GET /api/v1/document-inbox") return reply(200, waiting);
    return reply(200, { patients: [], practitioners: [], organizations: [] });
  });
}

const pdf = (name = "Jan_Kowalski_wyniki.pdf") => new File(["%PDF"], name, { type: "application/pdf" });

function dropFiles(files: File[]): void {
  const event = new Event("drop", { cancelable: true });
  Object.assign(event, { dataTransfer: { types: ["Files"], files, items: [] } });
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

const postsToInbox = () =>
  vi.mocked(apiFetch).mock.calls.filter(([url, init]) => String(url) === "/api/v1/document-inbox" && (init as RequestInit | undefined)?.method === "POST");

beforeEach(() => {
  push.mockReset();
  vi.mocked(apiFetch).mockReset();
  const inbox = useDocumentInbox();
  inbox.waiting.value = [];
  inbox.rejected.value = null;
  inbox.failed.value = false;
  useNotifications().notifications.value = [];
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
});

describe("global search and the document inbox (CORE-512)", () => {
  it("@CORE-512 AC5 a file dropped anywhere is stored, the search stays closed and a toast links to the Inbox", async () => {
    api();
    const w = mountApp();
    dropFiles([pdf()]);
    await flushPromises();

    expect(postsToInbox()).toHaveLength(1);
    expect(w.find('[data-testid="gs-search"]').exists()).toBe(false);
    const toast = useNotifications().notifications.value.at(-1);
    expect(toast?.message).toBe("Added to the document inbox");
    await toast?.action?.run();
    expect(push).toHaveBeenCalledWith({ name: "inbox" });
  });

  it("@CORE-512 AC4 several files dropped at once are all stored, and more than 5 are refused with a message", async () => {
    api();
    mountApp();
    dropFiles([pdf("a.pdf"), pdf("b.pdf"), pdf("c.pdf")]);
    await flushPromises();
    expect(postsToInbox()).toHaveLength(3);

    vi.mocked(apiFetch).mockClear();
    dropFiles(Array.from({ length: 6 }, (_, i) => pdf(`f${i}.pdf`)));
    await flushPromises();
    expect(postsToInbox()).toHaveLength(0);
    expect(useNotifications().notifications.value.at(-1)?.message).toBe("You can add up to 5 files at once.");
  });

  it("@CORE-512 AC4 a file type we do not accept is refused with a message and nothing is uploaded", async () => {
    api();
    mountApp();
    dropFiles([new File(["x"], "a.exe", { type: "application/x-msdownload" })]);
    await flushPromises();

    expect(useNotifications().notifications.value.at(-1)?.message).toBe("Only PDF, JPG, PNG and HEIC files are accepted.");
    expect(postsToInbox()).toHaveLength(0);
  });

  it("@CORE-512 AC6 a rep gets no drop zone, no inbox line, and a dragged text selection is ignored", async () => {
    api(WAITING);
    const rep = mountApp("rep");
    dropFiles([pdf()]);
    await flushPromises();
    expect(vi.mocked(apiFetch)).not.toHaveBeenCalled();
    await rep.get('[data-testid="gs-trigger"]').trigger("click");
    await flushPromises();
    expect(rep.find('[data-testid="gs-inbox-line"]').exists()).toBe(false);

    rep.unmount();
    wrapper = undefined;
    mountApp("doctor");
    const textDrag = new Event("drop", { cancelable: true });
    Object.assign(textDrag, { dataTransfer: { types: ["text/plain"], files: [], items: [] } });
    window.dispatchEvent(textDrag);
    await flushPromises();
    expect(postsToInbox()).toHaveLength(0);
  });

  it("@CORE-512 AC5 the palette shows one shortcut line with the count and the soonest deletion date, and it opens the Inbox", async () => {
    api(WAITING);
    const w = mountApp();
    await w.get('[data-testid="gs-trigger"]').trigger("click");
    await flushPromises();

    const line = w.get('[data-testid="gs-inbox-line"]');
    expect(line.text()).toContain("Files waiting: 1");
    expect(line.text()).toContain(new Date(WAITING[0]!.expiresAt).toLocaleDateString());
    expect(w.find('[data-testid="gs-file"]').exists()).toBe(false);
    expect(w.find('[data-testid="gs-inbox"]').exists()).toBe(false);

    await line.trigger("click");
    await flushPromises();
    expect(push).toHaveBeenCalled();
  });

  it("@CORE-512 AC5 with nothing waiting the palette has no inbox line", async () => {
    api([]);
    const w = mountApp();
    await w.get('[data-testid="gs-trigger"]').trigger("click");
    await flushPromises();
    expect(w.find('[data-testid="gs-inbox-line"]').exists()).toBe(false);
  });

  it("@CORE-512 AC7 the new inbox keys exist in all three languages and read in Polish and Mexican Spanish", async () => {
    api(WAITING);
    const w = mountApp("doctor", "pl");
    await w.get('[data-testid="gs-trigger"]').trigger("click");
    await flushPromises();
    expect(w.get('[data-testid="gs-inbox-line"]').text()).toContain("Pliki czekające: 1");
    w.unmount();
    wrapper = undefined;

    const w2 = mountApp("doctor", "mx");
    await w2.get('[data-testid="gs-trigger"]').trigger("click");
    await flushPromises();
    expect(w2.get('[data-testid="gs-inbox-line"]').text()).toContain("Archivos en espera: 1");

    const keys = Object.keys(en).filter((k) => k.startsWith("search.inbox.") || k.startsWith("user.inbox."));
    expect(keys.length).toBeGreaterThan(30);
    for (const k of keys) {
      expect(k in pl, `pl ${k}`).toBe(true);
      expect(k in mx, `mx ${k}`).toBe(true);
    }
  });
});
