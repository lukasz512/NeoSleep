/** The patient app's bottom tabs (NEO-336). Config, not markup: a tab is added here when its screen ships. */
export interface PatientTab {
  key: string;
  to: string;
  labelKey: string;
  icon: "nav-dashboard" | "calendar" | "menu";
}

export const PATIENT_TABS: readonly PatientTab[] = [
  { key: "home", to: "/p", labelKey: "patientNav.home", icon: "nav-dashboard" },
  { key: "visit", to: "/p/cita", labelKey: "patientNav.visit", icon: "calendar" },
  { key: "more", to: "/p/mas", labelKey: "patientNav.more", icon: "menu" },
];
