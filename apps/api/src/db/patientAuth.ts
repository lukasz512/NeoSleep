import type { PoolClient } from "pg";
import { AppError, DatabaseError } from "../errors.js";

/** Single-column read for buildPatientContext()'s per-request token_version check (ADR-030).
 *  Null when the patient does not exist or is soft-deleted. */
export async function getPatientTokenVersion(client: PoolClient, patientId: string): Promise<number | null> {
  try {
    const r = await client.query<{ token_version: number }>(
      `SELECT token_version FROM patient WHERE id = $1 AND deleted_at IS NULL`,
      [patientId]
    );
    return r.rows[0]?.token_version ?? null;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new DatabaseError("getPatientTokenVersion", err);
  }
}

export interface PatientSelf {
  id: string;
  identity_id: string;
}

export async function getPatientSelf(client: PoolClient, patientId: string): Promise<PatientSelf | null> {
  try {
    const r = await client.query<PatientSelf>(
      `SELECT id, identity_id FROM patient WHERE id = $1 AND deleted_at IS NULL`,
      [patientId]
    );
    return r.rows[0] ?? null;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new DatabaseError("getPatientSelf", err);
  }
}
