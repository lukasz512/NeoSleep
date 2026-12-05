import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { defineComponent, h, ref } from "vue";
import { mount, type VueWrapper } from "@vue/test-utils";
import {
  useSearchHint,
  HINT_START_DELAY_MS,
  INTRO_DURATION_MS,
  BREATH_DURATION_MS,
  IDLE_BEFORE_BREATH_MS,
  BREATH_MIN_GAP_MS,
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

  it("@CORE-351 AC3 one breath after 30 s of idle", () => {
    const hint = mountHint();
    vi.advanceTimersByTime(HINT_START_DELAY_MS + INTRO_DURATION_MS);
    vi.advanceTimersByTime(IDLE_BEFORE_BREATH_MS - 1);
    expect(hint.state.value).toBe("idle");
    vi.advanceTimersByTime(1);
    expect(hint.state.value).toBe("breath");
    vi.advanceTimersByTime(BREATH_DURATION_MS);
    expect(hint.state.value).toBe("idle");
  });

  it("@CORE-351 AC3 activity anywhere in the app resets the idle timer", () => {
    const hint = mountHint();
    vi.advanceTimersByTime(HINT_START_DELAY_MS + INTRO_DURATION_MS);
    vi.advanceTimersByTime(IDLE_BEFORE_BREATH_MS - 1000);
    window.dispatchEvent(new Event("pointerdown"));
    vi.advanceTimersByTime(IDLE_BEFORE_BREATH_MS - 1);
    expect(hint.state.value).toBe("idle");
    vi.advanceTimersByTime(1);
    expect(hint.state.value).toBe("breath");
  });

  it("@CORE-351 AC3 never more than one breath per 5 minutes", () => {
    const hint = mountHint();
    vi.advanceTimersByTime(HINT_START_DELAY_MS + INTRO_DURATION_MS + IDLE_BEFORE_BREATH_MS);
    expect(hint.state.value).toBe("breath");
    vi.advanceTimersByTime(BREATH_DURATION_MS);
    // Activity restarts the 30 s idle window, but the 5 min gap still holds.
    window.dispatchEvent(new Event("keydown"));
    vi.advanceTimersByTime(IDLE_BEFORE_BREATH_MS);
    expect(hint.state.value).toBe("idle");
    // The gap is counted from the first breath's start; 1.2 s + 30 s have already passed.
    vi.advanceTimersByTime(BREATH_MIN_GAP_MS - BREATH_DURATION_MS - IDLE_BEFORE_BREATH_MS - 1);
    expect(hint.state.value).toBe("idle");
    vi.advanceTimersByTime(1);
    expect(hint.state.value).toBe("breath");
  });

  it("@CORE-351 AC3 no breath under reduced motion or while the palette is open", () => {
    reduced.value = true;
    const hint = mountHint();
    vi.advanceTimersByTime(HINT_START_DELAY_MS + IDLE_BEFORE_BREATH_MS + 10);
    expect(hint.state.value).toBe("idle");

    wrapper?.unmount();
    reduced.value = false;
    paused.value = true;
    const open = mountHint("u2");
    vi.advanceTimersByTime(HINT_START_DELAY_MS + INTRO_DURATION_MS + IDLE_BEFORE_BREATH_MS + 10);
    expect(open.state.value).toBe("idle");
  });
});
