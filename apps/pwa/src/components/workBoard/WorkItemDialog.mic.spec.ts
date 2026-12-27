import { describe, it, expect, vi, afterEach } from "vitest";
import { mount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { setActivePinia, createPinia } from "pinia";
import { createVuetify } from "vuetify";
import * as vuetifyComponents from "vuetify/components";
import * as vuetifyDirectives from "vuetify/directives";
import { ref } from "vue";
import en from "@i18n/en.json";
import WorkItemDialog from "./WorkItemDialog.vue";

/** CORE-673: the New item dialog leads with one big mic; stopping it sends the transcript to the AI draft. */
const apiFetch = vi.fn();
vi.mock("../../composables/useApi", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}));

const voice = { enabled: ref(true), state: ref("idle"), loadStatus: vi.fn(), start: vi.fn(), stop: vi.fn(), reset: vi.fn() };
vi.mock("../../composables/useVoiceInput", () => ({ useVoiceInput: () => voice }));

const q = (id: string) => document.querySelector(`[data-testid='${id}']`);
const wrappers: VueWrapper[] = [];
const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body }) as Response;

async function render() {
  setActivePinia(createPinia());
  const wrapper = mount(WorkItemDialog, {
    props: { itemKey: null, creating: true, teams: [{ key: "CORE", name: "Core", kind: "platform" }], defaultTeam: "CORE" },
    global: {
      plugins: [createI18n({ legacy: false, locale: "en", messages: { en } }), createVuetify({ components: vuetifyComponents, directives: vuetifyDirectives })],
    },
    attachTo: document.body,
  });
  wrappers.push(wrapper);
  await flushPromises();
}

afterEach(() => {
  wrappers.splice(0).forEach((w) => w.unmount());
  voice.enabled.value = true;
  voice.state.value = "idle";
  vi.clearAllMocks();
});

describe("New item dictation mic (CORE-673)", () => {
  it("@CORE-673 AC1 shows one mic button above the note and says what to do", async () => {
    apiFetch.mockImplementation(async () => ok({ items: [] }));
    await render();
    const mic = q("work-item-mic") as HTMLButtonElement;
    expect(mic).not.toBeNull();
    expect(q("work-item-mic-box")!.textContent).toContain("Tap and say what is needed");
    const note = q("work-item-note")!;
    expect(mic.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("@CORE-673 AC1 hides the mic when the server has no transcription, the text box stays", async () => {
    apiFetch.mockImplementation(async () => ok({ items: [] }));
    voice.enabled.value = false;
    await render();
    expect(q("work-item-mic")).toBeNull();
    expect(q("work-item-note")).not.toBeNull();
  });

  it("@CORE-673 AC2 tapping stop sends the transcript to the AI draft and fills the fields", async () => {
    apiFetch.mockImplementation(async (path: string) =>
      path.endsWith("/draft") ? ok({ title: "Sheet will not close", problem: "p", change: "c", done_when: "d" }) : ok({ items: [] }),
    );
    voice.start.mockImplementation(async () => {
      voice.state.value = "listening";
      return true;
    });
    voice.stop.mockResolvedValue("the sheet will not close");
    await render();
    (q("work-item-mic") as HTMLButtonElement).click();
    await flushPromises();
    expect(voice.start).toHaveBeenCalled();
    expect(q("work-item-mic-box")!.textContent).toContain("Listening");
    (q("work-item-mic") as HTMLButtonElement).click();
    await flushPromises();
    const draftCall = apiFetch.mock.calls.find((c) => String(c[0]).endsWith("/draft"))!;
    expect(JSON.parse(String((draftCall[1] as RequestInit).body))).toEqual({ note: "the sheet will not close" });
    expect((q("work-item-title")!.querySelector("textarea") as HTMLTextAreaElement).value).toBe("Sheet will not close");
  });

  it("@CORE-673 AC3 a blocked microphone says so and leaves the text box usable", async () => {
    apiFetch.mockImplementation(async () => ok({ items: [] }));
    voice.state.value = "denied";
    await render();
    expect(q("work-item-mic-box")!.textContent).toContain("Microphone access is blocked");
    expect((q("work-item-note")!.querySelector("textarea") as HTMLTextAreaElement).disabled).toBe(false);
  });
});
