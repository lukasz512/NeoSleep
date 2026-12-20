import { onBeforeUnmount, onMounted } from "vue";

const FIELD = "input, textarea, select, [contenteditable='true']";

/** Delay for the on-screen keyboard to finish opening before we measure. */
export const KEYBOARD_SETTLE_MS = 300;

/**
 * CORE-675: on a phone the keyboard covers the lower half of the screen, so
 * a focused field is scrolled to the middle of what is left. Touch devices
 * only (coarse pointer); desktop focus never moves the page.
 */
export function scrollFieldIntoView(target: EventTarget | null, coarse: boolean): boolean {
  if (!coarse || !(target instanceof HTMLElement) || !target.matches(FIELD)) return false;
  target.scrollIntoView({ block: "center", behavior: "smooth" });
  return true;
}

export function useFocusIntoView(): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const onFocusIn = (e: FocusEvent) => {
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    clearTimeout(timer);
    timer = setTimeout(() => scrollFieldIntoView(e.target, coarse), KEYBOARD_SETTLE_MS);
  };
  onMounted(() => document.addEventListener("focusin", onFocusIn));
  onBeforeUnmount(() => {
    document.removeEventListener("focusin", onFocusIn);
    clearTimeout(timer);
  });
}
