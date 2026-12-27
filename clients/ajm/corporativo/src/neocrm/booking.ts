/**
 * Demo booking from the page (CORE-627). It talks to the same public booking routes as the NeoSleep
 * widget, with kind=neocrm so the event, the mail and the lead handling are neoCRM's own. Nothing is
 * requested until the visitor opens the booking, so the page keeps its "does not follow you" promise.
 */
export interface Slot {
  start: string;
  end: string;
  available: boolean;
}

export interface DayOfSlots {
  key: string;
  label: string;
  slots: Slot[];
}

export interface BookingInput {
  slot: Slot;
  name: string;
  email: string;
  company: string;
  lang: string;
  brief: readonly string[];
}

/** Read at call time, so a build without VITE_API_URL simply has no booking (the mail button remains). */
export function apiBase(): string {
  return ((import.meta.env.VITE_API_URL as string | undefined) ?? "").replace(/\/+$/, "");
}

/** The booking API answered with a status the page can explain to the visitor. */
export class BookingError extends Error {
  constructor(readonly status: number) {
    super(`booking ${status}`);
  }
}

export type SubmitProblem = "invalid" | "taken" | "limit" | "other";

export function problemOf(err: unknown): SubmitProblem {
  const status = err instanceof BookingError ? err.status : 0;
  if (status === 400) return "invalid";
  if (status === 409) return "taken";
  if (status === 429) return "limit";
  return "other";
}

export async function loadSlots(): Promise<Slot[]> {
  const res = await fetch(`${apiBase()}/api/v1/booking/slots`);
  if (!res.ok) throw new Error(`slots ${res.status}`);
  const data = (await res.json()) as { slots?: Slot[] };
  return (data.slots ?? []).filter((s) => s.available);
}

export async function bookDemo(input: BookingInput): Promise<{ meetLink?: string }> {
  const [firstName = "", ...rest] = input.name.trim().split(/\s+/);
  const res = await fetch(`${apiBase()}/api/v1/booking/book`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      kind: "neocrm",
      start: input.slot.start,
      end: input.slot.end,
      firstName,
      lastName: rest.join(" "),
      email: input.email.trim(),
      institution: input.company.trim(),
      lang: input.lang,
      brief: input.brief,
    }),
  });
  if (!res.ok) throw new BookingError(res.status);
  return (await res.json()) as { meetLink?: string };
}

/** Free slots grouped by the visitor's local day, labelled in the page language. */
export function groupByDay(slots: readonly Slot[], locale: string): DayOfSlots[] {
  const days = new Map<string, DayOfSlots>();
  for (const slot of slots) {
    const d = new Date(slot.start);
    const key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    if (!days.has(key)) {
      days.set(key, { key, label: new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long" }).format(d), slots: [] });
    }
    days.get(key)!.slots.push(slot);
  }
  return [...days.values()];
}

export function timeLabel(slot: Slot, locale: string): string {
  return new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(new Date(slot.start));
}
