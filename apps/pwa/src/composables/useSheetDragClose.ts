import { onBeforeUnmount, watch, type Ref } from "vue";

/** CORE-773: a downward drag of at least this many px closes the sheet. */
export const SHEET_CLOSE_PX = 96;
/** A quick flick closes sooner: px per ms and a minimum travel. */
export const SHEET_FLICK_SPEED = 0.6;
export const SHEET_FLICK_MIN_PX = 30;
/** Finger travel before a touch counts as a drag, so taps stay taps. */
const DRAG_START_PX = 8;

/** True when a release at `dy` px with `speed` px/ms should close the sheet. */
export function shouldCloseSheet(dy: number, speed: number): boolean {
  return dy > SHEET_CLOSE_PX || (dy > SHEET_FLICK_MIN_PX && speed > SHEET_FLICK_SPEED);
}

interface Options {
  /** The full-screen layer that holds the sheet (and its scrim). */
  root: Ref<HTMLElement | null>;
  /** The inner list that scrolls; a drag that starts in it only moves the sheet when it is at its top. */
  scroller: Ref<HTMLElement | null>;
  /** Only on phones, only while open. */
  enabled: Ref<boolean>;
  /** Follows the finger: px offset while dragging, null when released. */
  onOffset: (px: number | null) => void;
  onClose: () => void;
}

/**
 * Native iOS sheet feel: the page behind does not scroll, and a downward drag from
 * anywhere on the sheet (scrim, field, list at its top) pulls it down, not only
 * from the grabber. Touch events, because the list must keep its own scrolling.
 */
export function useSheetDragClose(o: Options): void {
  let y0 = 0;
  let lastY = 0;
  let lastT = 0;
  let speed = 0;
  let dragging = false;
  let startInScroller = false;
  let startAtTop = false;
  let attached: HTMLElement | null = null;
  let prevOverflow = "";

  const inGrabber = (t: EventTarget | null) => t instanceof Element && !!t.closest(".gs-grabber");

  function onStart(e: TouchEvent) {
    if (inGrabber(e.target)) return; // the grabber has its own pointer drag
    y0 = lastY = e.touches[0].clientY;
    lastT = performance.now();
    speed = 0;
    dragging = false;
    const sc = o.scroller.value;
    startInScroller = !!sc && e.target instanceof Node && sc.contains(e.target);
    startAtTop = !sc || sc.scrollTop <= 0;
  }
  function onMove(e: TouchEvent) {
    if (inGrabber(e.target)) return;
    const y = e.touches[0].clientY;
    const dy = y - y0;
    if (!dragging) {
      const canDrag = !startInScroller || startAtTop;
      if (canDrag && dy > DRAG_START_PX) dragging = true;
      else if (!startInScroller) {
        e.preventDefault(); // never scroll the page under the sheet
        return;
      } else return;
    }
    const now = performance.now();
    speed = (y - lastY) / Math.max(now - lastT, 1);
    lastY = y;
    lastT = now;
    e.preventDefault();
    o.onOffset(Math.max(0, dy));
  }
  function onEnd(e: TouchEvent) {
    if (!dragging) return;
    dragging = false;
    const dy = (e.changedTouches[0]?.clientY ?? lastY) - y0;
    o.onOffset(null);
    if (shouldCloseSheet(dy, speed)) o.onClose();
  }

  function detach() {
    if (!attached) return;
    attached.removeEventListener("touchstart", onStart);
    attached.removeEventListener("touchmove", onMove);
    attached.removeEventListener("touchend", onEnd);
    attached.removeEventListener("touchcancel", onEnd);
    attached = null;
    document.documentElement.style.overflow = prevOverflow;
  }
  function attach(el: HTMLElement) {
    attached = el;
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd, { passive: true });
    el.addEventListener("touchcancel", onEnd, { passive: true });
    prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
  }

  watch(
    [o.root, o.enabled],
    ([el, on]) => {
      detach();
      if (el && on) attach(el);
    },
    { flush: "post" },
  );
  onBeforeUnmount(detach);
}
