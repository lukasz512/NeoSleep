/**
 * The seam between the page's own parcel (paper.ts) and the brand studio's parcel (brand3d.ts), like factoryLink.ts:
 * the page parcel flies to the shop's right edge and hides, the studio's copy walks through the shop and out by the
 * left edge, and the page parcel takes over there and goes on down to the factory.
 */
export type Spot = { x: number; y: number; size: number };
export type StudioLink = {
  /** 0 to 1: the page parcel flies to the shop's right edge */
  enter: number;
  /** 0 to 1: the studio's parcel walks from the right edge to the left one */
  walk: number;
  /** 0 to 1: the page parcel has come out by the left edge and goes on down the page */
  after: number;
  /** the two spots in window px (they move with the scroll) */
  enterAt: Spot | null;
  exitAt: Spot | null;
};

let probe: (() => { enter: Spot; exit: Spot } | null) | null = null;
export function setStudioProbe(fn: (() => { enter: Spot; exit: Spot } | null) | null): void {
  probe = fn;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));

export function walkOf(top: number, vh: number): number {
  return clamp((vh * 0.45 - top) / (vh * 0.4));
}

export function studioLink(): StudioLink | null {
  const el = document.querySelector<HTMLElement>("[data-brand-studio]");
  const canvas = el?.querySelector<HTMLElement>("canvas");
  if (!el || !canvas) return null;
  const r = el.getBoundingClientRect();
  const vh = window.innerHeight;
  const spots = probe ? probe() : null;
  const cr = canvas.getBoundingClientRect();
  const at = (s: Spot | undefined): Spot | null => (s ? { x: cr.left + s.x, y: cr.top + s.y, size: s.size } : null);
  return {
    enter: clamp((vh * 0.95 - r.top) / (vh * 0.5)),
    walk: walkOf(r.top, vh),
    after: clamp((vh * 0.05 - r.top) / (vh * 0.4)),
    enterAt: at(spots?.enter),
    exitAt: at(spots?.exit),
  };
}
