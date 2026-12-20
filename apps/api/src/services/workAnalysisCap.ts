/**
 * Daily cap for automatic ticket analyses (CORE-591, D4). No runner executes the
 * analysis yet; this is the limit that runner will read, kept as one config value.
 *
 * Conservative default: 5 analyses a day. Override with WORK_ANALYSIS_DAILY_CAP
 * (a whole number, 0 switches automatic analysis off).
 */
export const DEFAULT_WORK_ANALYSIS_DAILY_CAP = 5;

export function workAnalysisDailyCap(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.WORK_ANALYSIS_DAILY_CAP;
  if (raw === undefined || raw.trim() === "") return DEFAULT_WORK_ANALYSIS_DAILY_CAP;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : DEFAULT_WORK_ANALYSIS_DAILY_CAP;
}

/** True while another analysis fits under today's cap. */
export function analysisAllowed(doneToday: number, cap: number = workAnalysisDailyCap()): boolean {
  return doneToday < cap;
}
