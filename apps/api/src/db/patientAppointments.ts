import type { PoolClient } from "pg";
import { ConflictError } from "../errors.js";

/** Owner-scoped visit data for the patient app (NEO-336). Every query takes the patient id from the verified token. */

export interface PatientSelfView {
  id: string;
  first_name: string | null;
}

export async function getPatientHome(client: PoolClient, patientId: string): Promise<PatientSelfView | null> {
  const r = await client.query<PatientSelfView>(
    `SELECT p.id, COALESCE(i.preferred_name, i.first_name) AS first_name
       FROM patient p JOIN identities i ON i.id = p.identity_id
      WHERE p.id = $1 AND p.deleted_at IS NULL`,
    [patientId],
  );
  return r.rows[0] ?? null;
}

export interface PatientAppointmentRow {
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

export async function listPatientAppointments(client: PoolClient, patientId: string): Promise<PatientAppointmentRow[]> {
  const r = await client.query<PatientAppointmentRow>(
    `SELECT a.id, a.start_at, a.end_at, a.timezone, a.status, a.location_type, a.online_url,
            NULLIF(trim(concat_ws(' ', di.first_name, di.last_name)), '') AS doctor_name,
            o.name AS clinic_name
       FROM appointment a
       JOIN practitioner d ON d.id = a.practitioner_id
       JOIN identities di ON di.id = d.identity_id
       LEFT JOIN organization o ON o.id = a.organization_id
      WHERE a.patient_id = $1 AND a.deleted_at IS NULL
      ORDER BY a.start_at DESC`,
    [patientId],
  );
  return r.rows;
}

export interface AppointmentRequestRow {
  id: string;
  preferred_slots: string[];
  note: string | null;
  status: string;
  created_at: string;
}

const REQ_COLS = "id, preferred_slots, note, status, created_at";

export async function listAppointmentRequests(client: PoolClient, patientId: string): Promise<AppointmentRequestRow[]> {
  const r = await client.query<AppointmentRequestRow>(
    `SELECT ${REQ_COLS} FROM appointment_request WHERE patient_id = $1 ORDER BY created_at DESC`,
    [patientId],
  );
  return r.rows;
}

export async function insertAppointmentRequest(
  client: PoolClient,
  patientId: string,
  slots: string[],
  note: string | null,
): Promise<AppointmentRequestRow> {
  try {
    const r = await client.query<AppointmentRequestRow>(
      `INSERT INTO appointment_request (patient_id, preferred_slots, note) VALUES ($1, $2::jsonb, $3) RETURNING ${REQ_COLS}`,
      [patientId, JSON.stringify(slots), note],
    );
    return r.rows[0]!;
  } catch (err) {
    if ((err as { code?: string }).code === "23505") throw new ConflictError("A request is already waiting for the clinic");
    throw err;
  }
}

/** Cancels the caller's own pending request; null when it isn't theirs or isn't pending. */
export async function cancelAppointmentRequest(client: PoolClient, patientId: string, id: string): Promise<AppointmentRequestRow | null> {
  const r = await client.query<AppointmentRequestRow>(
    `UPDATE appointment_request SET status = 'cancelled', updated_at = now()
      WHERE id = $1 AND patient_id = $2 AND status = 'pending' RETURNING ${REQ_COLS}`,
    [id, patientId],
  );
  return r.rows[0] ?? null;
}
