// Canned sample data for the patient assistant. There is no backend yet.
export const ASSISTANT_IS_SAMPLE = true;

export interface AssistantEntry {
  id: "apnea" | "results" | "jaw" | "visit" | "fallback";
  pattern: RegExp;
  /** i18n key of the quick question label */
  question: string;
  answer: string;
  sources: string[];
  action: string;
  /** Route the answer action opens */
  to: string;
}

export const ASSISTANT_ENTRIES: AssistantEntry[] = [
  { id: "apnea", pattern: /apnea|apnoea|pausa|pause/i, question: "patientAssistant.q.apnea", answer: "patientAssistant.a.apnea", sources: ["patientAssistant.src.faq", "patientAssistant.src.study"], action: "patientAssistant.act.rest", to: "/p/progreso" },
  { id: "results", pattern: /resultado|cu[aá]ndo|result|when|kiedy/i, question: "patientAssistant.q.results", answer: "patientAssistant.a.results", sources: ["patientAssistant.src.faq", "patientAssistant.src.web"], action: "patientAssistant.act.path", to: "/p" },
  { id: "jaw", pattern: /duele|dolor|mand[ií]bula|jaw|pain|szcz[eę]k|b[oó]l/i, question: "patientAssistant.q.jaw", answer: "patientAssistant.a.jaw", sources: ["patientAssistant.src.care"], action: "patientAssistant.act.clinic", to: "/p/mas" },
  { id: "visit", pattern: /cita|horario|visit|appointment|wizyt/i, question: "patientAssistant.q.visit", answer: "patientAssistant.a.visit", sources: ["patientAssistant.src.agenda"], action: "patientAssistant.act.visit", to: "/p" },
];

export const ASSISTANT_FALLBACK: AssistantEntry = {
  id: "fallback",
  pattern: /$^/,
  question: "",
  answer: "patientAssistant.a.fallback",
  sources: ["patientAssistant.src.none"],
  action: "patientAssistant.act.clinic",
  to: "/p/mas",
};

export function matchAssistantEntry(text: string): AssistantEntry {
  return ASSISTANT_ENTRIES.find((e) => e.pattern.test(text)) ?? ASSISTANT_FALLBACK;
}
