import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { defineComponent, nextTick } from "vue";
import { mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { useMotionPreferenceStore } from "@stores";

const mockAnimate = vi.fn(() => ({ finished: Promise.resolve() }));
vi.mock("motion", () => ({
  animate: (...args: unknown[]) => mockAnimate(...args),
}));

import OriginDialogTransition from "./OriginDialogTransition.vue";
import { MOTION } from "./motionTokens";

const TestHost = defineComponent({
  components: { OriginDialogTransition },
  props: { show: { type: Boolean, default: false } },
  template: `<OriginDialogTransition><div v-if="show" class="content">content</div></OriginDialogTransition>`,
});

const wrappers: VueWrapper[] = [];

beforeEach(() => {
  setActivePinia(createPinia());
});

afterEach(() => {
  for (const w of wrappers.splice(0)) w.unmount();
  mockAnimate.mockClear();
});

describe("OriginDialogTransition", () => {
  it("skips the spring animation and applies instantly when motion should be reduced", async () => {
    useMotionPreferenceStore().setPreference("reduced");
    const wrapper = mount(TestHost, {
      props: { show: false },
      global: { stubs: { transition: false } },
    });
    wrappers.push(wrapper);

    await wrapper.setProps({ show: true });
    await nextTick();

    expect(mockAnimate).not.toHaveBeenCalled();
    const el = wrapper.find(".content").element as HTMLElement;
    expect(el.style.opacity).toBe("1");
  });

  it("@CORE-541 AC7 grows from 0.6 on the shared spring and leaves faster", async () => {
    useMotionPreferenceStore().setPreference("full");
    const wrapper = mount(TestHost, { props: { show: false }, global: { stubs: { transition: false } } });
    wrappers.push(wrapper);
    await wrapper.setProps({ show: true });
    await nextTick();
    await wrapper.setProps({ show: false });
    await nextTick();
    const calls = mockAnimate.mock.calls as unknown as [unknown, { transform: string[] }, { duration: number }][];
    expect(calls[0]![1].transform).toEqual(["scale(0.6)", "scale(1)"]);
    expect(calls[1]![1].transform).toEqual(["scale(1)", "scale(0.9)"]);
    expect(calls[0]![2]).toMatchObject({ type: "spring", duration: MOTION.durationIn, bounce: MOTION.bounce });
    expect(calls[1]![2].duration).toBe(MOTION.durationOut);
  });

  it("runs a spring animation via motion's animate() when motion is not reduced", async () => {
    useMotionPreferenceStore().setPreference("full");
    const wrapper = mount(TestHost, {
      props: { show: false },
      global: { stubs: { transition: false } },
    });
    wrappers.push(wrapper);

    await wrapper.setProps({ show: true });
    await nextTick();

    expect(mockAnimate).toHaveBeenCalledTimes(1);
    const [, , options] = mockAnimate.mock.calls[0]!;
    expect(options).toMatchObject({ type: "spring" });
  });
});
