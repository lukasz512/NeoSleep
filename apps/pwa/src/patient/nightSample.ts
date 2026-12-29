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

/** Share of each night that was NOT calm, oldest first (sample). The last one is the newest night. */
export const NIGHT_ROUGH = [52, 49, 44, 38, 33, 30, 24, 21, 19, 18] as const;
export const NIGHT_LAST = NIGHT_ROUGH.length - 1;
/** First sample night is dated 20 Dec 2026 (UTC noon so every timezone formats the same day). */
const FIRST_NIGHT = Date.UTC(2026, 11, 20, 12);

const LEVELS = [1, 2, 1, 1, 3, 5, 6, 4, 2, 1, 1, 1, 2, 4, 7, 9, 8, 5, 3, 1, 1, 1, 1, 2, 2, 1, 1, 3, 6, 5, 2, 1, 1, 1, 2, 1, 1, 1, 1, 1];

export interface NightDay {
  index: number;
  date: Date;
  calmPct: number;
  softPct: number;
  loudPct: number;
  blocks: NightLevel[];
  heights: number[];
  dot: NightLevel;
}

export function nightDay(index: number): NightDay {
  const rough = NIGHT_ROUGH[index] ?? NIGHT_ROUGH[NIGHT_LAST];
  const soft = Math.round(rough * 0.65);
  const values = Array.from({ length: 32 }, (_, j) => Math.max(1, Math.round(LEVELS[(j + index * 3) % LEVELS.length] * (0.35 + rough / 45))));
  return {
    index,
    date: new Date(FIRST_NIGHT + index * 86_400_000),
    calmPct: 100 - rough,
    softPct: soft,
    loudPct: rough - soft,
    blocks: values.map((v): NightLevel => (v > 6 ? "loud" : v > 3 ? "soft" : "calm")),
    heights: values.map((v) => Math.min(96, 8 + v * 9)),
    dot: rough > 40 ? "loud" : rough > 25 ? "soft" : "calm",
  };
}

/** Before the device vs now (sample): bar widths in percent. */
export const COMPARE_SAMPLE = {
  beforeCalm: 48,
  nowCalm: 82,
  deltas: [
    { key: "loud", before: 80, now: 22 },
    { key: "moments", before: 75, now: 30 },
    { key: "energy", before: 40, now: 80 },
  ],
} as const;
