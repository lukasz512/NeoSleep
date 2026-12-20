/**
 * Presenter helpers (CORE-440): the silent 0-10 rating gesture and the
 * per-slide clock. Pure, so they are tested without a browser.
 */

export interface SlideView {
  slide: number;
  duration_sec: number;
  /** 0-10, or null when the slide was never rated (not the same as 0). */
  rating: number | null;
}

/** Top of the stage = 10, bottom = 0. Positions outside the stage clamp. */
export function ratingFromPosition(y: number, top: number, height: number): number {
  if (height <= 0) return 0;
  const fromTop = Math.min(Math.max((y - top) / height, 0), 1);
  return Math.round((1 - fromTop) * 10);
}

/** A rating needs a clearly vertical drag, so a horizontal swipe or a tap never rates. */
export function isRatingDrag(dx: number, dy: number, minDistance = 48): boolean {
  return Math.abs(dy) >= minDistance && Math.abs(dy) > Math.abs(dx) * 1.5;
}

export function isPageSwipe(dx: number, dy: number, minDistance = 48): boolean {
  return Math.abs(dx) >= minDistance && Math.abs(dx) > Math.abs(dy) * 1.5;
}

/** Counts how long each slide was on screen and keeps its last rating. */
export function createSlideTracker() {
  const seconds = new Map<number, number>();
  const ratings = new Map<number, number>();
  const order: number[] = [];
  let current: number | null = null;
  let since = 0;

  function leave(nowMs: number) {
    if (current === null) return;
    seconds.set(current, (seconds.get(current) ?? 0) + Math.max(0, nowMs - since) / 1000);
    current = null;
  }

  return {
    show(slide: number, nowMs: number) {
      leave(nowMs);
      current = slide;
      since = nowMs;
      if (!order.includes(slide)) order.push(slide);
    },
    rate(slide: number, rating: number) {
      ratings.set(slide, rating);
      if (!order.includes(slide)) order.push(slide);
    },
    finish(nowMs: number): SlideView[] {
      leave(nowMs);
      return [...order]
        .sort((a, b) => a - b)
        .map((slide) => ({
          slide,
          duration_sec: Math.round(seconds.get(slide) ?? 0),
          rating: ratings.has(slide) ? (ratings.get(slide) as number) : null,
        }));
    },
  };
}
