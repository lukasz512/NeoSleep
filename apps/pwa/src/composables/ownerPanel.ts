/**
 * Owner Panel, Development section (CORE-670, docs/stories/core-670-owner-panel-development.md):
 * what waits for the owner, derived from the work board's own items. The server has no
 * "waiting for owner" field, so the rule lives here: Needs Review whose code is not on dev/prod
 * (or held), plus open items labelled `decision` / `form`.
 */
import { fetchWorkItems } from "./useWorkBoard";
import type { WorkItem, WorkStatus } from "../types/workBoard";

/** From this many days of waiting a row is flagged (with the number, not by colour alone). */
export const STALE_AFTER_DAYS = 5;
const DAY_MS = 86_400_000;

export type WaitingKind = "decision" | "form" | "artifact";

export interface WaitingRow {
  key: string;
  title: string;
  kind: WaitingKind;
  ageDays: number;
  stale: boolean;
}

/** Same rule as `waitingForReview` in infrastructure/scripts/board.mjs. */
function isWaitingForReview(item: WorkItem): boolean {
  return item.status === "needs_review" && (item.git_state !== "dev" && item.git_state !== "prod" || item.labels.includes("hold"));
}

function kindOf(item: WorkItem): WaitingKind | null {
  if (item.labels.includes("decision")) return "decision";
  if (item.labels.includes("form")) return "form";
  return isWaitingForReview(item) ? "artifact" : null;
}

export function buildWaitingRows(items: readonly WorkItem[], now: Date = new Date()): WaitingRow[] {
  const rows: (WaitingRow & { since: number })[] = [];
  for (const item of items) {
    const kind = kindOf(item);
    if (!kind) continue;
    const since = Date.parse(item.status_changed_at);
    const ageDays = Math.max(0, Math.floor((now.getTime() - since) / DAY_MS));
    rows.push({ key: item.key, title: item.title, kind, ageDays, stale: ageDays >= STALE_AFTER_DAYS, since });
  }
  return rows.sort((a, b) => a.since - b.since).map(({ since: _since, ...row }) => row);
}

export function countDoneThisWeek(done: readonly WorkItem[], now: Date = new Date()): number {
  return done.filter((i) => i.completed_at !== null && now.getTime() - Date.parse(i.completed_at) <= 7 * DAY_MS).length;
}

export interface OwnerDevelopment {
  rows: WaitingRow[];
  building: number;
  needsReview: number;
  doneThisWeek: number;
}

const OPEN_LIMIT = 200;
const DONE_STATUSES: readonly WorkStatus[] = ["done"];

export async function loadOwnerDevelopment(): Promise<OwnerDevelopment> {
  const [open, done] = await Promise.all([fetchWorkItems({ limit: OPEN_LIMIT }), fetchWorkItems({ statuses: DONE_STATUSES, limit: 100 })]);
  return {
    rows: buildWaitingRows(open.items),
    building: open.counts.building ?? 0,
    needsReview: open.counts.needs_review ?? 0,
    doneThisWeek: countDoneThisWeek(done.items),
  };
}
