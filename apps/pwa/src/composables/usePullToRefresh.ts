import { onBeforeUnmount, onMounted } from "vue";

/** Finger travel (px) past which letting go refreshes. */
export const PULL_THRESHOLD_PX = 90;

/**
 * CORE-676: a pull counts only from the very top of the page, downwards,
 * far enough, and mostly vertical (so a horizontal swipe is not a pull).
 */
export function isPullToRefresh(scrollTop: number, dx: number, dy: number): boolean {
  return scrollTop <= 0 && dy >= PULL_THRESHOLD_PX && Math.abs(dx) < dy / 2;
}

/** Pull-down-to-refresh on touch screens; the page scrolls on the window. */
export function usePullToRefresh(refresh: () => void | Promise<void>): void {
  let startX = 0;
  let startY = 0;
  let tracking = false;

  const onStart = (e: TouchEvent) => {
    const t = e.touches[0];
    tracking = !!t && window.scrollY <= 0;
    if (t) {
      startX = t.clientX;
      startY = t.clientY;
    }
  };
  const onEnd = (e: TouchEvent) => {
    const t = e.changedTouches[0];
    if (!tracking || !t) return;
    tracking = false;
    if (isPullToRefresh(window.scrollY, t.clientX - startX, t.clientY - startY)) void refresh();
  };
  const onCancel = () => {
    tracking = false;
  };

  onMounted(() => {
    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchend", onEnd, { passive: true });
    document.addEventListener("touchcancel", onCancel, { passive: true });
  });
  onBeforeUnmount(() => {
    document.removeEventListener("touchstart", onStart);
    document.removeEventListener("touchend", onEnd);
    document.removeEventListener("touchcancel", onCancel);
  });
}
