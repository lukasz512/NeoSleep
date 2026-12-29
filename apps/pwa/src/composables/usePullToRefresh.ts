import { onBeforeUnmount, onMounted, ref, type Ref } from "vue";

/** Finger travel (px) past which letting go refreshes. */
export const PULL_THRESHOLD_PX = 90;

/** The ring never travels further than this, however far the finger goes. */
export const PULL_MAX_TRAVEL_PX = 72;
/** Sheet offset while refreshing: the fixed ring (36 px) plus margin fits above it. */
export const PULL_HOLD_PX = 56;

/**
 * CORE-676: a pull counts only from the very top of the page, downwards,
 * far enough, and mostly vertical (so a horizontal swipe is not a pull).
 */
export function isPullToRefresh(
  scrollTop: number,
  dx: number,
  dy: number,
): boolean {
  return scrollTop <= 0 && dy >= PULL_THRESHOLD_PX && Math.abs(dx) < dy / 2;
}

/** CORE-761: 0..1 fill of the ring for a finger travel of `dy` px. */
export function pullProgress(dy: number): number {
  return Math.min(Math.max(dy, 0) / PULL_THRESHOLD_PX, 1);
}

/** CORE-761: ring travel with rubber-band resistance, so it slows down as it goes. */
export function pullTravel(dy: number): number {
  const p = pullProgress(dy);
  return PULL_MAX_TRAVEL_PX * (1 - Math.pow(1 - p, 2));
}

export interface PullToRefreshState {
  /** 0..1 while the finger pulls. */
  progress: Ref<number>;
  /** Ring offset in px below the bar. */
  travel: Ref<number>;
  /** Viewport y of the list's top edge at rest; the ring sits in the gap below it. */
  anchorTop: Ref<number>;
  /** True from release until the refresh settles. */
  refreshing: Ref<boolean>;
}

/**
 * Pull-down-to-refresh on touch screens; the page scrolls on the window, so the
 * browser's own bounce moves the content and the ring follows the finger.
 */
export function usePullToRefresh(
  refresh: () => void | Promise<void>,
): PullToRefreshState {
  const progress = ref(0);
  const travel = ref(0);
  const refreshing = ref(false);
  const anchorTop = ref(0);
  let startX = 0;
  let startY = 0;
  let tracking = false;

  /** The sheet follows the finger by --pull-offset; the ring sits in the gap it opens. */
  let clearTimer: ReturnType<typeof setTimeout> | undefined;
  const setOffset = (px: number) => {
    const sheet = document.querySelector<HTMLElement>(".layout-main__inner");
    if (!sheet) return;
    clearTimeout(clearTimer);
    if (px > 0) sheet.setAttribute("data-pulling", "");
    sheet.style.setProperty("--pull-offset", `${px}px`);
    // Keep the attribute until the settle-back transition has played.
    if (px === 0) clearTimer = setTimeout(() => sheet.removeAttribute("data-pulling"), 300);
  };
  const reset = () => {
    progress.value = 0;
    travel.value = 0;
    setOffset(0);
  };
  const onStart = (e: TouchEvent) => {
    const t = e.touches[0];
    tracking = !!t && window.scrollY <= 0 && !refreshing.value;
    if (tracking)
      anchorTop.value =
        document.querySelector(".layout-main__inner")?.getBoundingClientRect()
          .top ?? 0;
    if (t) {
      startX = t.clientX;
      startY = t.clientY;
    }
  };
  const onMove = (e: TouchEvent) => {
    const t = e.touches[0];
    if (!tracking || !t) return;
    const dx = t.clientX - startX;
    const dy = t.clientY - startY;
    if (window.scrollY > 0 || dy <= 0 || Math.abs(dx) >= dy / 2) {
      reset();
      return;
    }
    progress.value = pullProgress(dy);
    travel.value = pullTravel(dy);
    setOffset(travel.value);
  };
  const onEnd = async (e: TouchEvent) => {
    const t = e.changedTouches[0];
    if (!tracking || !t) return;
    tracking = false;
    if (
      !isPullToRefresh(window.scrollY, t.clientX - startX, t.clientY - startY)
    ) {
      reset();
      return;
    }
    refreshing.value = true;
    progress.value = 1;
    // Hold the sheet low enough that the fixed ring sits fully in the gap.
    setOffset(PULL_HOLD_PX);
    try {
      await refresh();
    } finally {
      refreshing.value = false;
      reset();
    }
  };
  const onCancel = () => {
    tracking = false;
    reset();
  };

  onMounted(() => {
    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchmove", onMove, { passive: true });
    document.addEventListener("touchend", onEnd, { passive: true });
    document.addEventListener("touchcancel", onCancel, { passive: true });
  });
  onBeforeUnmount(() => {
    document.removeEventListener("touchstart", onStart);
    document.removeEventListener("touchmove", onMove);
    document.removeEventListener("touchend", onEnd);
    document.removeEventListener("touchcancel", onCancel);
  });

  return { progress, travel, refreshing, anchorTop };
}
