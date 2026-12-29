import type { PatientNight } from "./api";

const WINDOW = 7;

const avg = (rows: PatientNight[]): number => Math.round(rows.reduce((sum, n) => sum + n.calm_pct, 0) / rows.length);

/**
 * Average % calm of the newest 7 logged nights and of the 7 before them (NEO-348). `nights` is newest first.
 * `previous` is null until there is at least one earlier night; `recent` is null with no nights at all.
 */
export function calmTrend(nights: readonly PatientNight[]): { recent: number | null; previous: number | null } {
  const recentRows = nights.slice(0, WINDOW);
  const previousRows = nights.slice(WINDOW, WINDOW * 2);
  return {
    recent: recentRows.length ? avg(recentRows) : null,
    previous: previousRows.length ? avg(previousRows) : null,
  };
}
