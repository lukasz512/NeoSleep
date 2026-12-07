import { APP_STORAGE_KEYS } from "../config/storageKeys";

export type RecentKind = "patient" | "practitioner" | "organization";
export interface RecentRecord {
  kind: RecentKind;
  id: string;
  label: string;
}

export const MAX_RECENTS = 5;
const KINDS: readonly string[] = ["patient", "practitioner", "organization"];

function keyFor(userId: string): string {
  return `${APP_STORAGE_KEYS.spotlightRecentsPrefix}${userId}`;
}

function isRecent(r: unknown): r is RecentRecord {
  if (!r || typeof r !== "object") return false;
  const o = r as Record<string, unknown>;
  return typeof o.id === "string" && typeof o.label === "string" && typeof o.kind === "string" && KINDS.includes(o.kind);
}

/** The last records this user opened from the spotlight box, newest first. Local to the device; storage may be blocked. */
export function readRecents(userId: string | undefined): RecentRecord[] {
  if (!userId) return [];
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(keyFor(userId)) ?? "[]");
    return Array.isArray(raw) ? raw.filter(isRecent).slice(0, MAX_RECENTS) : [];
  } catch {
    return [];
  }
}

export function rememberRecent(userId: string | undefined, record: RecentRecord): void {
  if (!userId) return;
  const rest = readRecents(userId).filter((r) => !(r.kind === record.kind && r.id === record.id));
  try {
    localStorage.setItem(keyFor(userId), JSON.stringify([record, ...rest].slice(0, MAX_RECENTS)));
  } catch {
    // benign: blocked or full storage, the box simply shows no recents
  }
}
