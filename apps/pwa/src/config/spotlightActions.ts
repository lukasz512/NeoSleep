/**
 * Quick actions shown in the empty spotlight box (CORE-418). Data, not markup: a tenant or role
 * changes this list without touching the palette. `roles` omitted = every signed-in role.
 */
export interface SpotlightAction {
  id: string;
  labelKey: string;
  icon: string;
  target: { name: string; query?: Record<string, string> };
  roles?: readonly string[];
}

export const SPOTLIGHT_ACTIONS: readonly SpotlightAction[] = [
  { id: "new-patient", labelKey: "search.actions.newPatient", icon: "nav-patients", target: { name: "patients", query: { new: "1" } }, roles: ["admin", "manager", "doctor"] },
  { id: "book-appointment", labelKey: "search.actions.bookAppointment", icon: "nav-calendar", target: { name: "calendar" } },
];
