/**
 * Appointment times live in the clinic's zone (appointment.timezone, NEO-27 /
 * ADR-026): a visit at 10:00 in Mexico City reads 10:00 for everyone, whatever
 * the viewer's own device zone. Native Intl only — no date library in the PWA.
 */

const pad = (n: number) => String(n).padStart(2, "0");

const formatters = new Map<string, Intl.DateTimeFormat>();

/**
 * One Intl.DateTimeFormat per locale + options. Building one costs far more than
 * calling format(), and the calendar and lists ask for the same few per appointment.
 */
function formatter(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let fmt = formatters.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(locale, options);
    formatters.set(key, fmt);
  }
  return fmt;
}

/** Wall-clock parts of `iso` as seen in `timeZone`. */
function zonedParts(iso: string, timeZone: string): { y: number; m: number; d: number; h: number; min: number } {
  const parts = formatter("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { y: get("year"), m: get("month"), d: get("day"), h: get("hour"), min: get("minute") };
}

/** "YYYY-MM-DD HH:mm" in `timeZone` — the format VCalendar positions events by. */
export function toZonedCalendarDateTime(iso: string, timeZone: string): string {
  const p = zonedParts(iso, timeZone);
  return `${p.y}-${pad(p.m)}-${pad(p.d)} ${pad(p.h)}:${pad(p.min)}`;
}

/** "YYYY-MM-DDTHH:mm" in `timeZone` — a datetime-local input's value. */
export function toZonedInputValue(iso: string, timeZone: string): string {
  return toZonedCalendarDateTime(iso, timeZone).replace(" ", "T");
}

/** "YYYY-MM-DD" of `iso` in `timeZone` — groups the phone list by the clinic's day. */
export function zonedDateKey(iso: string, timeZone: string): string {
  return toZonedCalendarDateTime(iso, timeZone).slice(0, 10);
}

/**
 * Inverse of toZonedInputValue: a wall-clock "YYYY-MM-DDTHH:mm" meant in
 * `timeZone` → UTC ISO. Two passes settle DST edges (the offset at the guess
 * can differ from the offset at the answer).
 */
export function zonedInputToIso(wall: string, timeZone: string): string {
  const [date, time] = wall.split("T");
  const [y, m, d] = (date ?? "").split("-").map(Number);
  const [h, min] = (time ?? "").split(":").map(Number);
  const target = Date.UTC(y!, m! - 1, d!, h!, min!);
  let guess = target;
  for (let i = 0; i < 2; i++) {
    const p = zonedParts(new Date(guess).toISOString(), timeZone);
    const seen = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min);
    guess += target - seen;
  }
  return new Date(guess).toISOString();
}

/**
 * Default start of a new booking (CORE-167): tomorrow as the viewer sees it, at
 * the clinic's next full hour. Reading the date in the clinic zone put it on
 * "yesterday" for a viewer already past midnight (PL viewer, MX clinic).
 */
export function defaultBookingWall(now: Date, clinicZone: string, viewerZone: string): string {
  const nextHour = new Date(Math.floor(now.getTime() / 3_600_000 + 1) * 3_600_000).toISOString();
  const [y, m, d] = zonedDateKey(now.toISOString(), viewerZone).split("-").map(Number);
  const tomorrow = new Date(Date.UTC(y!, m! - 1, d! + 1)).toISOString().slice(0, 10);
  return `${tomorrow}T${toZonedInputValue(nextHour, clinicZone).slice(11)}`;
}

/** The viewer's own zone — used for a new booking, before the server has fixed the clinic's. */
export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

/** "10:00–11:00" in `timeZone`, localized. */
export function formatTimeRange(startIso: string, endIso: string, timeZone: string, locale: string): string {
  const fmt = formatter(locale, { timeZone, hour: "2-digit", minute: "2-digit" });
  return `${fmt.format(new Date(startIso))}–${fmt.format(new Date(endIso))}`;
}

/** "Mon, 12 Oct" in `timeZone`, localized. */
export function formatDayLabel(iso: string, timeZone: string, locale: string): string {
  return formatter(locale, { timeZone, weekday: "short", day: "numeric", month: "short" }).format(new Date(iso));
}

/** Short zone label ("CST", "GMT+2") for the "times in clinic time" hint. */
export function timeZoneLabel(iso: string, timeZone: string, locale: string): string {
  const parts = formatter(locale, { timeZone, timeZoneName: "short" }).formatToParts(new Date(iso));
  return parts.find((p) => p.type === "timeZoneName")?.value ?? timeZone;
}

/** "GMT-6", "GMT+5:30" — the zone's offset at `iso`, the same in every language (CORE-244). */
export function utcOffsetLabel(iso: string, timeZone: string): string {
  const p = zonedParts(iso, timeZone);
  const at = new Date(iso);
  const minutes = Math.round((Date.UTC(p.y, p.m - 1, p.d, p.h, p.min) - at.setUTCSeconds(0, 0)) / 60_000);
  const abs = Math.abs(minutes);
  const rest = abs % 60 ? `:${pad(abs % 60)}` : "";
  return `GMT${minutes < 0 ? "-" : "+"}${Math.floor(abs / 60)}${rest}`;
}

/**
 * The doctor's other bookings on `dayIso` as wall-clock "HH:mm" intervals in
 * `timeZone` — AppDateField strikes through the slots a new booking would
 * overlap (NEO-132). Cancelled visits free their slot; the visit being edited
 * doesn't block itself. A booking crossing midnight is clipped to the day.
 */
export function takenIntervalsOnDay(
  appointments: { id: string; status: string; start_at: string; end_at: string }[],
  dayIso: string,
  timeZone: string,
  excludeId?: string | null,
): { start: string; end: string }[] {
  const out: { start: string; end: string }[] = [];
  for (const a of appointments) {
    if (a.status === "cancelled" || a.id === excludeId) continue;
    const start = toZonedCalendarDateTime(a.start_at, timeZone);
    const end = toZonedCalendarDateTime(a.end_at, timeZone);
    if (start.slice(0, 10) > dayIso || end.slice(0, 10) < dayIso) continue;
    out.push({
      start: start.slice(0, 10) < dayIso ? "00:00" : start.slice(11),
      end: end.slice(0, 10) > dayIso ? "23:59" : end.slice(11),
    });
  }
  return out;
}
