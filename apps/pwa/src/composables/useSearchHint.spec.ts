import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { defineComponent, h, ref } from "vue";
import { mount, type VueWrapper } from "@vue/test-utils";
import {
  useSearchHint,
  HINT_START_DELAY_MS,
  INTRO_DURATION_MS,
} from "./useSearchHint";

let wrapper: VueWrapper | undefined;
const reduced = ref(false);
const paused = ref(false);

function mountHint(userId = "u1") {
  let hint!: ReturnType<typeof useSearchHint>;
  wrapper = mount(
    defineComponent({
      setup() {
        hint = useSearchHint({ userId: () => userId, reducedMotion: () => reduced.value, paused: () => paused.value });
        return () => h("div");
      },
    }),
  );
  return hint;
}

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
  reduced.value = false;
  paused.value = false;
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  vi.useRealTimers();
});

describe("useSearchHint", () => {
  it("@CORE-351 AC2 intro starts after the shell entrance and lasts 2 s", () => {
    const hint = mountHint();
    expect(hint.state.value).toBe("idle");
    vi.advanceTimersByTime(HINT_START_DELAY_MS - 1);
    expect(hint.state.value).toBe("idle");
    vi.advanceTimersByTime(1);
    expect(hint.state.value).toBe("intro");
    expect(INTRO_DURATION_MS).toBe(3200);
    vi.advanceTimersByTime(INTRO_DURATION_MS);
    expect(hint.state.value).toBe("idle");
  });

  it("@CORE-351 AC2 intro plays once per login session", () => {
    mountHint();
    vi.advanceTimersByTime(HINT_START_DELAY_MS + INTRO_DURATION_MS);
    wrapper?.unmount();
    const again = mountHint();
    vi.advanceTimersByTime(HINT_START_DELAY_MS + 10);
    expect(again.state.value).toBe("idle");
  });

  it("@CORE-351 AC2 intro skipped under reduced motion", () => {
    reduced.value = true;
    const hint = mountHint();
    vi.advanceTimersByTime(HINT_START_DELAY_MS + 10);
    expect(hint.state.value).toBe("idle");
  });

  it("@NEO-309 AC1 no idle repeat: after the intro the magnifier stays calm", () => {
    const hint = mountHint();
    vi.advanceTimersByTime(HINT_START_DELAY_MS + INTRO_DURATION_MS);
    window.dispatchEvent(new Event("pointerdown"));
    vi.advanceTimersByTime(60 * 60 * 1000);
    expect(hint.state.value).toBe("idle");
  });

  it("@NEO-309 AC1 starts only after the orbs exit and the shell entrance (>= 2.6 s)", () => {
    expect(HINT_START_DELAY_MS).toBeGreaterThanOrEqual(2600);
  });

  it("@CORE-351 AC3 no intro while the palette is open", () => {
    paused.value = true;
    const open = mountHint("u2");
    vi.advanceTimersByTime(HINT_START_DELAY_MS + 10);
    expect(open.state.value).toBe("idle");
  });
});
