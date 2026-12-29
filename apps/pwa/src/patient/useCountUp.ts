import { onBeforeUnmount, ref, type Ref } from "vue";

/** True when the visitor asked the OS for less motion. */
export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Counts from 0 up to a target on `start()`. With reduced motion (or no rAF) the final value is set at once.
 * `progress` runs 0..1 so rings can grow in step with the number.
 */
export function useCountUp(target: () => number, durationMs = 1200): { value: Ref<number>; progress: Ref<number>; start: () => void } {
  const value = ref(0);
  const progress = ref(0);
  let frame = 0;

  function start(): void {
    cancelAnimationFrame?.(frame);
    const end = target();
    if (prefersReducedMotion() || typeof requestAnimationFrame !== "function") {
      value.value = end;
      progress.value = 1;
      return;
    }
    const t0 = performance.now();
    const tick = (now: number): void => {
      const p = Math.min(1, (now - t0) / durationMs);
      const eased = 1 - Math.pow(1 - p, 3);
      progress.value = eased;
      value.value = Math.round(end * eased);
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }

  onBeforeUnmount(() => {
    if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(frame);
  });
  return { value, progress, start };
}
