import type { PoolClient } from "pg";
import { AppError, DatabaseError } from "../errors.js";

/** patient_invite rows (migration 078, ADR-030 rule 3). Only the token hash is ever stored. */
export interface PatientInvite {
  id: string;
  patient_id: string;
  expires_at: Date;
  used_at: Date | null;
  cancelled_at: Date | null;
  sent_to_masked: string | null;
  created_at: Date;
}

const COLUMNS = `id, patient_id, expires_at, used_at, cancelled_at, sent_to_masked, created_at`;

function wrap(op: string, err: unknown): never {
  if (err instanceof AppError) throw err;
  throw new DatabaseError(op, err);
}

/** A new invite replaces the old one: earlier unused links stop working. */
export async function cancelOpenPatientInvites(client: PoolClient, patientId: string): Promise<void> {
  try {
    await client.query(
      `UPDATE patient_invite SET cancelled_at = now() WHERE patient_id = $1 AND used_at IS NULL AND cancelled_at IS NULL`,
      [patientId]
    );
  } catch (err) {
    wrap("cancelOpenPatientInvites", err);
  }
}

export async function insertPatientInvite(
  client: PoolClient,
  input: { patientId: string; tokenHash: string; expiresAt: Date; sentToMasked: string; createdBy: string | null }
): Promise<PatientInvite> {
  try {
    const r = await client.query<PatientInvite>(
      `INSERT INTO patient_invite (patient_id, token_hash, expires_at, sent_to_masked, created_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING ${COLUMNS}`,
      [input.patientId, input.tokenHash, input.expiresAt, input.sentToMasked, input.createdBy]
    );
    return r.rows[0]!;
  } catch (err) {
    return wrap("insertPatientInvite", err);
  }
}

/** Unused, not cancelled, not expired. Locks the row so two concurrent redeems cannot both win. */
export async function getUsablePatientInviteByHash(client: PoolClient, tokenHash: string): Promise<PatientInvite | null> {
  try {
    const r = await client.query<PatientInvite>(
      `SELECT ${COLUMNS} FROM patient_invite
       WHERE token_hash = $1 AND used_at IS NULL AND cancelled_at IS NULL AND expires_at > now()
       FOR UPDATE`,
      [tokenHash]
    );
    return r.rows[0] ?? null;
  } catch (err) {
    return wrap("getUsablePatientInviteByHash", err);
  }
}

export async function markPatientInviteUsed(client: PoolClient, id: string): Promise<void> {
  try {
    await client.query(`UPDATE patient_invite SET used_at = now() WHERE id = $1`, [id]);
  } catch (err) {
    wrap("markPatientInviteUsed", err);
  }
}

export async function getLatestPatientInvite(client: PoolClient, patientId: string): Promise<PatientInvite | null> {
  try {
    const r = await client.query<PatientInvite>(
      `SELECT ${COLUMNS} FROM patient_invite WHERE patient_id = $1 AND cancelled_at IS NULL ORDER BY created_at DESC LIMIT 1`,
      [patientId]
    );
    return r.rows[0] ?? null;
  } catch (err) {
    return wrap("getLatestPatientInvite", err);
  }
}
