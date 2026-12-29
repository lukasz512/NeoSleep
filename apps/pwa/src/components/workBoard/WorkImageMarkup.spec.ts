import { describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { createPinia } from "pinia";
import { createVuetify } from "vuetify";
import * as vuetifyComponents from "vuetify/components";
import * as vuetifyDirectives from "vuetify/directives";
import WorkImageMarkup from "./WorkImageMarkup.vue";
import { usePendingAttachments } from "../../composables/useWorkAttachments";
import en from "@i18n/en.json";

function fakeContext() {
  return { beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(), drawImage: vi.fn() };
}

describe("markup (CORE-595 P6)", () => {
  it("@CORE-595 AC4 a drawn screenshot is saved as a marked PNG", async () => {
    const ctx = fakeContext();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb) => cb(new Blob(["x"], { type: "image/png" })));
    const wrapper = mount(WorkImageMarkup, {
      props: { file: new File(["a"], "shot.png", { type: "image/png" }) },
      global: { plugins: [createPinia(), createVuetify({ components: vuetifyComponents, directives: vuetifyDirectives }), createI18n({ legacy: false, locale: "en", messages: { en } })] },
      attachTo: document.body,
    });
    const canvas = document.body.querySelector<HTMLCanvasElement>('[data-testid="work-markup-canvas"]');
    expect(canvas).not.toBeNull();
    const fire = (type: string) => canvas!.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { clientX: 10, clientY: 10, pointerId: 1 }));
    fire("pointerdown");
    fire("pointermove");
    fire("pointerup");
    expect(ctx.stroke).toHaveBeenCalled();
    document.body.querySelector<HTMLButtonElement>('[data-testid="work-markup-save"]')!.click();
    const saved = wrapper.emitted("save")?.[0]?.[0] as File;
    expect(saved.name).toBe("shot-marked.png");
    expect(saved.type).toBe("image/png");
    wrapper.unmount();
  });

  it("@CORE-595 AC4 the queue swaps the file for the marked one and keeps several screenshots", () => {
    URL.createObjectURL = vi.fn(() => "blob:x");
    URL.revokeObjectURL = vi.fn();
    const queue = usePendingAttachments();
    queue.add([new File(["1"], "a.png", { type: "image/png" }), new File(["2"], "b.png", { type: "image/png" })]);
    expect(queue.pending.value).toHaveLength(2);
    const id = queue.pending.value[0].id;
    queue.replace(id, new File(["3"], "a-marked.png", { type: "image/png" }));
    expect(queue.pending.value.map((p) => p.file.name)).toEqual(["a-marked.png", "b.png"]);
  });
});
