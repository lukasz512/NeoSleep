import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, ref } from "vue";
import { useDelayedLoading } from "./useDelayedLoading";

describe("useDelayedLoading", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function setup() {
    const loading = ref(true);
    const state = effectScope().run(() => useDelayedLoading(loading))!;
    const finish = async () => {
      loading.value = false;
      await nextTick();
    };
    return { loading, state, finish };
  }

  it("@CORE-566 AC2 an answer within 200 ms never shows a loading state", async () => {
    const { state, finish } = setup();
    await vi.advanceTimersByTimeAsync(199);
    expect(state.visible.value).toBe(false);
    await finish();
    await vi.advanceTimersByTimeAsync(1000);
    expect(state.visible.value).toBe(false);
    expect(state.holding.value).toBe(false);
  });

  it("@CORE-566 AC3 a slow answer shows it after 200 ms and keeps it at least 400 ms", async () => {
    const { state, finish } = setup();
    await vi.advanceTimersByTimeAsync(200);
    expect(state.visible.value).toBe(true);
    await vi.advanceTimersByTimeAsync(50);
    await finish();
    expect(state.holding.value).toBe(true);
    await vi.advanceTimersByTimeAsync(349);
    expect(state.visible.value).toBe(true);
    await vi.advanceTimersByTimeAsync(1);
    expect(state.visible.value).toBe(false);
    expect(state.holding.value).toBe(false);
  });

  it("@CORE-566 AC3 once the 400 ms have passed, the result shows as soon as it lands", async () => {
    const { state, finish } = setup();
    await vi.advanceTimersByTimeAsync(2000);
    await finish();
    expect(state.visible.value).toBe(false);
  });
});
