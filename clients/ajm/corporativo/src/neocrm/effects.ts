/** Impact effects (CORE-511): hit-stop, shake and confetti. Pure functions of time, so they are testable without a browser. */

/** The clock stands still this long when a hit lands (the frame-freeze that makes a blow feel heavy). */
export const HIT_STOP_MS = 100;
/** Moments on the impact clock (ms) where something is struck: the stamp press ends, the glove lands. */
export const HIT_TIMES: ReadonlyArray<number> = [1200, 2100];

/** The hit whose time lies in (prev, now], or -1. */
export function hitBetween(prev: number, now: number): number {
  return HIT_TIMES.findIndex((t) => prev < t && now >= t);
}

export const SHAKE_MS = 420;

/** Page shake in px for `age` ms after a hit: a damped wobble. Zero outside its life and when `power` is 0 (phone). */
export function shake(age: number, power: number): { x: number; y: number } {
  if (!(age >= 0) || age >= SHAKE_MS || power <= 0) return { x: 0, y: 0 };
  const k = 1 - age / SHAKE_MS;
  const a = k * k * 7 * power;
  return { x: Math.sin(age * 0.09) * a, y: Math.cos(age * 0.13) * a * 0.7 };
}

/** How many confetti pieces a burst throws: a phone gets fewer, and a reader who asked for less motion none. */
export function confettiCount(wide: boolean, reduced = false): number {
  return reduced ? 0 : wide ? 28 : 12;
}

export const CONFETTI_MS = 1600;
const COLORS = 4;

/** One confetti piece: position relative to the burst, spin, fade, and which of the palette colours it takes. */
export function confetti(age: number, i: number, n: number, size: number): { x: number; y: number; rot: number; alpha: number; color: number } {
  const t = age / 1000;
  const ang = (i / n) * Math.PI * 2 + i * 0.7;
  const speed = size * (2.2 + ((i * 37) % 10) / 10 * 2.4);
  const drag = 1 - Math.exp(-t * 2.6);
  return {
    x: Math.cos(ang) * speed * drag * 0.5,
    y: Math.sin(ang) * speed * drag * 0.5 - size * 0.6 * Math.sin(Math.min(t, 0.5) * Math.PI) + 90 * t * t * (size / 40),
    rot: t * (4 + (i % 5)) * (i % 2 ? 1 : -1),
    alpha: Math.max(0, Math.min(1, (CONFETTI_MS / 1000 - t) / 0.5)),
    color: i % COLORS,
  };
}
