/** Sample night for the "moment to moment" detail. Replaced by real recordings later. */
export const NIGHT_IS_SAMPLE = true;

export type NightLevel = "calm" | "soft" | "loud";

export interface NightMoment {
  time: string;
  kind: "soft" | "loudest" | "calm";
}

/** One block = 14 minutes starting at 23:00. 0..6 maps to calm (<=3), soft (4..6), loud (>6). */
const BLOCK_VALUES = [1, 1, 2, 1, 4, 2, 1, 1, 3, 5, 2, 1, 1, 2, 7, 8, 4, 2, 1, 1, 2, 1, 3, 1, 2, 4, 1, 1, 2, 1, 1, 1];

export const NIGHT_SAMPLE = {
  calmPct: 82,
  softPct: 12,
  loudPct: 6,
  startMinutes: 23 * 60,
  blockMinutes: 14,
  recordedMinutes: 460,
  blocks: BLOCK_VALUES.map((v): NightLevel => (v > 6 ? "loud" : v > 3 ? "soft" : "calm")),
  heights: BLOCK_VALUES.map((v) => Math.min(96, 8 + v * 9)),
  moments: [
    { time: "01:14", kind: "soft" },
    { time: "03:12", kind: "loudest" },
    { time: "05:40", kind: "calm" },
  ] as NightMoment[],
} as const;

export function clockAt(blockIndex: number): string {
  const total = NIGHT_SAMPLE.startMinutes + blockIndex * NIGHT_SAMPLE.blockMinutes;
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
