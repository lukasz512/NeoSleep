/** Impact timing (CORE-511): hit-stop only. The blow's one flourish is the POW bubble, drawn with the parcel. */

/** The clock stands still this long when a hit lands (the frame-freeze that makes a blow feel heavy). */
export const HIT_STOP_MS = 100;
/** Moments on the impact clock (ms) where something is struck. Index 0 is the stamp, which now comes after the factory and has its own clock, so only the kick (1) lands here. */
export const HIT_TIMES: ReadonlyArray<number> = [Number.POSITIVE_INFINITY, 1100];

/** The hit whose time lies in (prev, now], or -1. */
export function hitBetween(prev: number, now: number): number {
  return HIT_TIMES.findIndex((t) => prev < t && now >= t);
}
