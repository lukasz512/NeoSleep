/** The patient app's bottom tabs (NEO-336). Config, not markup: a tab is added here when its screen ships. */
export interface PatientTab {
  key: string;
  to: string;
  labelKey: string;
  icon: "nav-dashboard" | "calendar" | "menu" | "bell" | "form-history";
  /** Shows the unread notices count as a badge (NEO-346). */
  badge?: "notices";
}

export const PATIENT_TABS: readonly PatientTab[] = [
  { key: "home", to: "/p", labelKey: "patientNav.home", icon: "nav-dashboard" },
  { key: "visit", to: "/p/cita", labelKey: "patientNav.visit", icon: "calendar" },
  { key: "tasks", to: "/p/tareas", labelKey: "patientNav.tasks", icon: "form-history" },
  { key: "notices", to: "/p/avisos", labelKey: "patientNav.notices", icon: "bell", badge: "notices" },
  { key: "more", to: "/p/mas", labelKey: "patientNav.more", icon: "menu" },
];
