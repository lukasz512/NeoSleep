/**
 * The seam between the page's own parcel (paper.ts) and the 3D office's box (office3d.ts).
 * Both sides read the same numbers, so the parcel flies to the exact spot (and size) where the office box waits,
 * and the swap is not seen.
 */

/** where the office box rests when the stage is pinned and the scroll is at its start, in canvas px */
export type Rest = { x: number; y: number; size: number };
export type OfficeLink = {
  /** 0 to 1: the stage rises into the window; at 1 it is pinned and the office box is the parcel */
  enter: number;
  /** 0 to 1: the stage has unpinned and scrolls away */
  leave: number;
  /** the office box's resting place in window px once pinned */
  target: Rest | null;
};

let probe: (() => Rest | null) | null = null;
export function setOfficeProbe(fn: (() => Rest | null) | null): void {
  probe = fn;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
/** space under the pinned stage: none, it fills the window */
const BOTTOM_PAD = 0;

export function officeLink(): OfficeLink | null {
  const el = document.querySelector<HTMLElement>("[data-factory]");
  const canvas = el?.querySelector<HTMLElement>(".fac__canvas");
  const stage = el?.querySelector<HTMLElement>(".fac__stage");
  if (!el || !canvas || !stage) return null;
  const r = el.getBoundingClientRect();
  const vh = window.innerHeight;
  const stuck = parseFloat(getComputedStyle(stage).top) || 0;
  const enter = clamp((vh * 0.85 - r.top) / Math.max(1, vh * 0.85 - stuck));
  const leave = clamp((vh - BOTTOM_PAD - r.bottom) / (vh * 0.5));
  const rest = probe ? probe() : null;
  const cr = canvas.getBoundingClientRect();
  return { enter, leave, target: rest ? { x: cr.left + rest.x, y: stuck + rest.y, size: rest.size } : null };
}
