import type { PoolClient } from "pg";
import { ValidationError } from "../errors.js";

/** Self-reported nights of the signed-in patient (NEO-348). Never an apnea result: apnea figures come from the sleep study only. */

export interface PatientNight {
  date: string;
  calm_pct: number;
  hours_slept: number;
  device_worn: boolean;
  sleepiness: number;
  jaw_pain: boolean;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function int(raw: unknown, field: string, min: number, max: number): number {
  if (typeof raw !== "number" || !Number.isInteger(raw) || raw < min || raw > max) {
    throw new ValidationError(`${field} must be a whole number from ${min} to ${max}`, field);
  }
  return raw;
}

function bool(raw: unknown, field: string): boolean {
  if (typeof raw !== "boolean") throw new ValidationError(`${field} must be true or false`, field);
  return raw;
}

/** Validates the request body; the date may not be in the future. */
export function parseNight(body: unknown): PatientNight {
  const b = (body ?? {}) as Record<string, unknown>;
  if (typeof b.date !== "string" || !DATE_RE.test(b.date) || Number.isNaN(Date.parse(b.date))) {
    throw new ValidationError("date must be YYYY-MM-DD", "date");
  }
  // Allow one day ahead so a patient in a timezone east of the server can log "today".
  if (Date.parse(b.date) > Date.now() + 86_400_000) throw new ValidationError("date cannot be in the future", "date");
  const hours = b.hours_slept;
  if (typeof hours !== "number" || !Number.isFinite(hours) || hours < 0 || hours > 16) {
    throw new ValidationError("hours_slept must be from 0 to 16", "hours_slept");
  }
  return {
    date: b.date,
    calm_pct: int(b.calm_pct, "calm_pct", 0, 100),
    hours_slept: Math.round(hours * 10) / 10,
    device_worn: bool(b.device_worn, "device_worn"),
    sleepiness: int(b.sleepiness, "sleepiness", 1, 5),
    jaw_pain: bool(b.jaw_pain, "jaw_pain"),
  };
}

export async function saveNight(client: PoolClient, patientId: string, n: PatientNight): Promise<PatientNight> {
  await client.query(
    `INSERT INTO patient_night (patient_id, night_date, calm_pct, hours_slept, device_worn, sleepiness, jaw_pain)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (patient_id, night_date) DO UPDATE
       SET calm_pct = EXCLUDED.calm_pct, hours_slept = EXCLUDED.hours_slept, device_worn = EXCLUDED.device_worn,
           sleepiness = EXCLUDED.sleepiness, jaw_pain = EXCLUDED.jaw_pain, updated_at = now()`,
    [patientId, n.date, n.calm_pct, n.hours_slept, n.device_worn, n.sleepiness, n.jaw_pain],
  );
  return n;
}

export async function listNights(client: PoolClient, patientId: string): Promise<PatientNight[]> {
  const r = await client.query<{ date: string; calm_pct: number; hours_slept: string; device_worn: boolean; sleepiness: number; jaw_pain: boolean }>(
    `SELECT to_char(night_date, 'YYYY-MM-DD') AS date, calm_pct, hours_slept, device_worn, sleepiness, jaw_pain
       FROM patient_night WHERE patient_id = $1 ORDER BY night_date DESC LIMIT 90`,
    [patientId],
  );
  return r.rows.map((row) => ({ ...row, hours_slept: Number(row.hours_slept) }));
}
