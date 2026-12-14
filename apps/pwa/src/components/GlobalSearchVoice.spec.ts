import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createI18n } from "vue-i18n";
import { ref } from "vue";
import en from "@i18n/en.json";
import pl from "@i18n/pl.json";
import mx from "@i18n/mx.json";

vi.mock("vue-router", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("../composables/useApi", async (orig) => ({
  ...(await orig<typeof import("../composables/useApi")>()),
  apiFetch: vi.fn(),
}));
vi.mock("../composables/useVisibleNavRoutes", () => ({
  useVisibleNavRoutes: () => ({ visibleNavItems: ref([{ path: "/patients", name: "patients", label: "Patients" }]) }),
}));

import { apiFetch } from "../composables/useApi";
import { useAuthStore } from "../stores/auth";
import { useVoiceInput } from "../composables/useVoiceInput";
import GlobalSearch from "./GlobalSearch.vue";

/**
 * CORE-484 voice input in the global search. Story: docs/stories/core-484-global-search-file-inbox.md.
 * The microphone and MediaRecorder are faked; the clip goes to our own API and is never kept.
 */
function reply(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

class FakeRecorder {
  mimeType = "audio/webm";
  ondataavailable: ((e: BlobEvent) => void) | null = null;
  onstop: (() => void) | null = null;
  start(): void {
    this.ondataavailable?.({ data: new Blob(["audio"]) } as BlobEvent);
  }
  stop(): void {
    this.onstop?.();
  }
}

let wrapper: VueWrapper | undefined;

function mountApp(locale: "en" | "pl" | "mx" = "en") {
  const pinia = createPinia();
  setActivePinia(pinia);
  useAuthStore().$patch({ user: { id: "u1", role: "doctor" } as never });
  const i18n = createI18n({ legacy: false, locale, messages: { en: en as never, pl: pl as never, mx: mx as never }, missingWarn: false });
  wrapper = mount(GlobalSearch, { global: { plugins: [pinia, i18n], stubs: { teleport: true } }, attachTo: document.body });
  return wrapper;
}

function mic(getUserMedia: () => Promise<unknown>) {
  Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia }, configurable: true });
  vi.stubGlobal("MediaRecorder", FakeRecorder);
}

beforeEach(() => {
  vi.mocked(apiFetch).mockReset();
  useVoiceInput().reset();
  useVoiceInput().enabled.value = false;
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  vi.unstubAllGlobals();
});

describe("global search voice input (CORE-484)", () => {
  it("@CORE-484 AC7 speaking fills the search box with the transcript and sends the clip only to our API", async () => {
    mic(async () => ({ getTracks: () => [{ stop: vi.fn() }] }));
    vi.mocked(apiFetch).mockImplementation(async (url) => {
      if (String(url) === "/api/v1/voice/status") return reply(200, { enabled: true });
      if (String(url) === "/api/v1/voice/transcribe") return reply(200, { text: "Jan Kowalski" });
      return reply(200, { patients: [], practitioners: [], organizations: [] });
    });
    const w = mountApp();
    await w.get('[data-testid="gs-trigger"]').trigger("click");
    await flushPromises();

    await w.get('[data-testid="gs-mic"]').trigger("click");
    await flushPromises();
    await w.get('[data-testid="gs-mic"]').trigger("click");
    await flushPromises();

    expect(w.get<HTMLInputElement>('[data-testid="gs-input"]').element.value).toBe("Jan Kowalski");
    const urls = vi.mocked(apiFetch).mock.calls.map(([u]) => String(u));
    expect(urls.filter((u) => u.includes("transcribe"))).toEqual(["/api/v1/voice/transcribe"]);
    expect(urls.some((u) => /^https?:/.test(u))).toBe(false);
  });

  it("@CORE-484 AC7 the microphone button stays hidden while no transcription provider is configured", async () => {
    mic(async () => ({ getTracks: () => [] }));
    vi.mocked(apiFetch).mockImplementation(async (url) =>
      String(url) === "/api/v1/voice/status" ? reply(200, { enabled: false }) : reply(200, { patients: [], practitioners: [], organizations: [] }),
    );
    const w = mountApp();
    await w.get('[data-testid="gs-trigger"]').trigger("click");
    await flushPromises();
    expect(w.find('[data-testid="gs-mic"]').exists()).toBe(false);
  });

  it("@CORE-484 AC8 a denied microphone shows a clear message in every language and typing still works", async () => {
    mic(async () => {
      throw new DOMException("denied", "NotAllowedError");
    });
    vi.mocked(apiFetch).mockImplementation(async (url) =>
      String(url) === "/api/v1/voice/status" ? reply(200, { enabled: true }) : reply(200, { patients: [], practitioners: [], organizations: [] }),
    );
    const w = mountApp();
    await w.get('[data-testid="gs-trigger"]').trigger("click");
    await flushPromises();
    await w.get('[data-testid="gs-mic"]').trigger("click");
    await flushPromises();

    expect(w.get('[data-testid="gs-voice-error"]').text()).toBe("Microphone access is blocked. You can still type.");
    await w.get('[data-testid="gs-input"]').setValue("Kowalski");
    expect(w.get<HTMLInputElement>('[data-testid="gs-input"]').element.value).toBe("Kowalski");

    for (const k of ["search.voice.start", "search.voice.stop", "search.voice.denied", "search.voice.error"]) {
      expect(k in pl, `pl ${k}`).toBe(true);
      expect(k in mx, `mx ${k}`).toBe(true);
    }
  });
});
