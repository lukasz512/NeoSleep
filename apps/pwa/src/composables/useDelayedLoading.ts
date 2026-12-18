import { computed, onScopeDispose, ref, toValue, watch, type MaybeRefOrGetter } from "vue";

/** CORE-566: an answer faster than this shows no loading state at all. */
export const LOADING_DELAY_MS = 200;
/** CORE-566: a loading state that did appear stays this long, so it never just blinks. */
export const LOADING_MIN_MS = 400;

/**
 * Turns a raw "is loading" flag into what the screen should do about it.
 * `visible`: draw the loading state. `holding`: not ready to show the result yet
 * (still loading, or the loading state has not been up for its minimum time).
 */
export function useDelayedLoading(source: MaybeRefOrGetter<boolean>) {
  const visible = ref(false);
  let shownAt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  watch(
    () => toValue(source),
    (loading) => {
      clearTimeout(timer);
      if (loading) {
        if (visible.value) return;
        timer = setTimeout(() => {
          visible.value = true;
          shownAt = Date.now();
        }, LOADING_DELAY_MS);
        return;
      }
      if (!visible.value) return;
      const left = LOADING_MIN_MS - (Date.now() - shownAt);
      if (left <= 0) visible.value = false;
      else timer = setTimeout(() => (visible.value = false), left);
    },
    { immediate: true },
  );

  onScopeDispose(() => clearTimeout(timer));

  return { visible, holding: computed(() => toValue(source) || visible.value) };
}
