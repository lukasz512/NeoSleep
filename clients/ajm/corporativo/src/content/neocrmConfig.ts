/**
 * Things only Łukasz can supply (CORE-627). While they are empty the page shows nothing for them:
 * no price on the onboarding card, and no team section.
 */
export interface TeamMember {
  name: string;
  /** Key under team.roles in the locale files, or plain text shown as is. */
  role: string;
  /** File name in neocrm/photos without the extension. */
  photo?: string;
}

/** "From" price of the onboarding service, in whole units of the currency. null = no price shown. */
export const ONBOARDING_FROM: { amount: number; currency: "EUR" } | null = null;

export const TEAM: readonly TeamMember[] = [];
