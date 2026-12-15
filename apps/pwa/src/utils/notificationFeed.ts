/**
 * The bell's list (CORE-4): which group a notification sits in, how its time
 * reads, what the badge says and when a swipe marks it read. Pure functions,
 * native Intl only (no date library in the PWA), so the rules are tested on
 * their own and AppNotificationCenter only renders them.
 */

export type NotificationActionKind = "call" | "reschedule";

/** Why a "needs action" event was closed by the visit's live state (CORE-437). */
export type NotificationResolution = "confirmed" | "rescheduled" | "cancelled" | "past";

export interface NotificationAction {
  kind: NotificationActionKind;
  href: string;
}

/** The fields the grouping needs; CenterNotification carries more. */
export interface FeedItem {
  id: string;
  createdAt: string;
  readAt: string | null;
  actions: NotificationAction[];
}

/** A day section of the bell: Today, Yesterday, then one section per older calendar day. */
export type FeedGroupKind = "today" | "yesterday" | "date";

export interface FeedGroup<T extends FeedItem> {
  /** Stable per local day ("2026-12-12"), so a section keeps its identity while rows come and go. */
  key: string;
  kind: FeedGroupKind;
  /** Noon of that local day, for the date heading. */
  date: Date;
  items: T[];
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const pad = (n: number) => String(n).padStart(2, "0");

/**
 * One section per local day (NEO-322): Today, Yesterday, then each older day by its
 * date. A day without a notification has no section; each lists the newest first.
 */
export function groupNotifications<T extends FeedItem>(items: readonly T[], now: Date = new Date()): FeedGroup<T>[] {
  const today = startOfDay(now);
  // A calendar step back, not `today - 24 h`: a daylight-saving day is 23 or 25 hours long.
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime();
  const sorted = [...items].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const groups: FeedGroup<T>[] = [];
  for (const item of sorted) {
    const created = new Date(item.createdAt);
    if (Number.isNaN(created.getTime())) continue;
    const key = `${created.getFullYear()}-${pad(created.getMonth() + 1)}-${pad(created.getDate())}`;
    let group = groups.find((g) => g.key === key);
    if (!group) {
      const day = startOfDay(created);
      const kind: FeedGroupKind = day >= today ? "today" : day >= yesterday ? "yesterday" : "date";
      group = { key, kind, date: new Date(created.getFullYear(), created.getMonth(), created.getDate(), 12), items: [] };
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups;
}

/** "Today", "Yesterday", then "Fri 12 Dec" (with the year when it differs from now's). */
export function formatGroupLabel(
  group: { kind: FeedGroupKind; date: Date },
  now: Date,
  bcp47: string,
  labels: { today: string; yesterday: string },
): string {
  if (group.kind === "today") return labels.today;
  if (group.kind === "yesterday") return labels.yesterday;
  return group.date
    .toLocaleDateString(bcp47, {
      weekday: "short",
      day: "numeric",
      month: "short",
      ...(group.date.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
    })
    .replace(/[.,]/g, "");
}

export interface TimeLabels {
  now: string;
  minutes: (n: number) => string;
}

/**
 * "now" under a minute, "12 min" under an hour, the clock time for the rest
 * of today, then a short date ("3 Oct"; with the year when it differs).
 * `bcp47` is the Intl locale (e.g. "es-MX" for the app's `mx`).
 */
export function formatNotificationTime(iso: string, now: Date, bcp47: string, labels: TimeLabels, opts: { clockOnly?: boolean } = {}): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const diffMin = Math.floor((now.getTime() - d.getTime()) / 60_000);
  if (diffMin < 1) return labels.now;
  if (diffMin < 60) return labels.minutes(diffMin);
  // Under a day heading the date is already on the section, so older rows show the clock only.
  if (opts.clockOnly || startOfDay(d) === startOfDay(now)) {
    return d.toLocaleTimeString(bcp47, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  }
  return d.toLocaleDateString(bcp47, {
    day: "numeric",
    month: "short",
    ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
  });
}

/** The bell's badge: nothing at 0, the count up to 9, then "9+". */
export function badgeLabel(count: number): string {
  if (count <= 0) return "";
  return count > 9 ? "9+" : String(count);
}

/** Phone: a row swiped this far left (px) marks the notification read. */
export const SWIPE_READ_DISTANCE = 72;

/** What a released horizontal swipe does: mark read, or spring back. */
export function swipeOutcome(dx: number): "read" | "back" {
  return dx <= -SWIPE_READ_DISTANCE ? "read" : "back";
}

/** The app's locale ids → Intl locales (`mx` is es-MX, see CLAUDE.md). */
const INTL_LOCALES: Record<string, string> = { en: "en-GB", pl: "pl-PL", mx: "es-MX" };

export function intlLocaleFor(locale: string): string {
  return INTL_LOCALES[locale] ?? locale;
}
