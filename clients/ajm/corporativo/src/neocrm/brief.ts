/** The services a visitor can add to the brief (CORE-627), in the order of the cards. */
export const SERVICES = ["onboarding", "import", "branding", "modules", "hours"] as const;
export type ServiceId = (typeof SERVICES)[number];

/** Toggle one service in or out, keeping the card order and never holding an unknown id. */
export function toggleService(current: readonly ServiceId[], id: ServiceId): ServiceId[] {
  const next = current.includes(id) ? current.filter((s) => s !== id) : [...current, id];
  return SERVICES.filter((s) => next.includes(s));
}

/** The brief as one line for the mail and WhatsApp text. Empty when nothing is picked. */
export function briefLine(labels: readonly string[], lead: string): string {
  return labels.length ? `${lead} ${labels.join(", ")}.` : "";
}

/** The price shown on the onboarding card, or null when no amount is configured. */
export function formatFrom(from: { amount: number; currency: string } | null, locale: string): string | null {
  if (!from || !(from.amount > 0)) return null;
  return new Intl.NumberFormat(locale, { style: "currency", currency: from.currency, maximumFractionDigits: 0 }).format(from.amount);
}
