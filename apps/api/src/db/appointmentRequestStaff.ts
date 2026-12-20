import type { PoolClient } from "pg";

/** Staff side of the patient's visit requests (NEO-338). Scope is applied by the caller through assertCanSeePatient. */

export interface StaffRequestRow {
  id: string;
  patient_id: string;
  patient_name: string;
  practitioner_id: string | null;
  territory_id: string | null;
  preferred_slots: string[];
  note: string | null;
  status: string;
  appointment_id: string | null;
  created_at: string;
}

const SELECT = `SELECT r.id, r.patient_id,
       NULLIF(trim(concat_ws(' ', i.first_name, i.last_name)), '') AS patient_name,
       p.practitioner_id, i.territory_id, r.preferred_slots, r.note, r.status, r.appointment_id, r.created_at
  FROM appointment_request r
  JOIN patient p ON p.id = r.patient_id AND p.deleted_at IS NULL
  JOIN identities i ON i.id = p.identity_id`;

export async function listStaffRequests(client: PoolClient, status: string | null, patientId: string | null): Promise<StaffRequestRow[]> {
  const r = await client.query<StaffRequestRow>(
    `${SELECT} WHERE ($1::text IS NULL OR r.status = $1) AND ($2::uuid IS NULL OR r.patient_id = $2) ORDER BY r.created_at DESC LIMIT 200`,
    [status, patientId],
  );
  return r.rows;
}

export async function getStaffRequest(client: PoolClient, id: string): Promise<StaffRequestRow | null> {
  const r = await client.query<StaffRequestRow>(`${SELECT} WHERE r.id = $1 FOR UPDATE OF r`, [id]);
  return r.rows[0] ?? null;
}

/** Closes a pending request; null when it is no longer pending (another clinician was first). */
export async function closeRequest(client: PoolClient, id: string, status: "confirmed" | "declined", appointmentId: string | null): Promise<boolean> {
  const r = await client.query(
    `UPDATE appointment_request SET status = $2, appointment_id = $3, updated_at = now() WHERE id = $1 AND status = 'pending'`,
    [id, status, appointmentId],
  );
  return (r.rowCount ?? 0) > 0;
}
