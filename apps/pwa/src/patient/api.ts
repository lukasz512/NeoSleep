import { patientApiFetch } from "./session";

export interface PatientMe {
  id: string;
  first_name: string | null;
}

export interface PatientAppointment {
  id: string;
  start_at: string;
  end_at: string;
  timezone: string;
  status: string;
  location_type: string;
  online_url: string | null;
  doctor_name: string | null;
  clinic_name: string | null;
}

export interface AppointmentRequest {
  id: string;
  preferred_slots: string[];
  note: string | null;
  status: "pending" | "confirmed" | "declined" | "cancelled";
  created_at: string;
}

export interface PatientStudy {
  id: string;
  study_date: string | null;
  status: string;
  study_type: string | null;
}
export interface PatientDocument {
  id: string;
  filename: string;
  mime_type: string | null;
  created_at: string;
}
export interface PatientConsent {
  id: string;
  purpose: string;
  granted_at: string;
  withdrawn_at: string | null;
}

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await patientApiFetch(`/api/v1/patient-app/${path}`, { ...init, handleErrors: false });
  if (!res.ok) throw new Error(`patient-app/${path} ${res.status}`);
  return (await res.json()) as T;
}

export const fetchMe = (): Promise<PatientMe> => json("me");
export const fetchAppointments = (): Promise<PatientAppointment[]> => json("appointments");
export const fetchRequests = (): Promise<AppointmentRequest[]> => json("appointment-requests");
export const sendRequest = (slots: string[], note: string): Promise<AppointmentRequest> =>
  json("appointment-requests", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slots, note }),
  });
export const cancelRequest = (id: string): Promise<AppointmentRequest> => json(`appointment-requests/${id}/cancel`, { method: "POST" });

/** BCP-47 tag for the app's internal locale id (`mx` is es-MX). */
export const dateLocale = (locale: string): string => (locale === "mx" ? "es-MX" : locale);

export const fetchStudies = (): Promise<PatientStudy[]> => json("studies");
export const fetchDocuments = (): Promise<PatientDocument[]> => json("documents");
export const fetchConsents = (): Promise<PatientConsent[]> => json("consents");

export interface PatientNotice {
  id: string;
  type: string;
  title: string;
  body: string | null;
  action_url: string | null;
  read_at: string | null;
  created_at: string;
}
export interface PatientNotices {
  items: PatientNotice[];
  unread: number;
}
export const fetchNotices = (): Promise<PatientNotices> => json("notifications");
export const markNoticeRead = (id: string): Promise<PatientNotice> => json(`notifications/${id}/read`, { method: "POST" });

export interface PatientTask {
  key: string;
  label: string;
  kind: "consent" | "form";
}
export const fetchTasks = (): Promise<{ items: PatientTask[] }> => json("tasks");
/** Issues the single-use link into the clinic's questionnaire flow; `keys` narrows it, none = everything open. */
export const startTasks = (keys?: string[]): Promise<{ token: string }> =>
  json("tasks/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ keys }) });

export interface PatientNight {
  date: string;
  calm_pct: number;
  hours_slept: number;
  device_worn: boolean;
  sleepiness: number;
  jaw_pain: boolean;
}
export const fetchNights = (): Promise<{ items: PatientNight[] }> => json("nights");
export const saveNightEntry = (night: PatientNight): Promise<PatientNight> =>
  json("nights", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(night) });
