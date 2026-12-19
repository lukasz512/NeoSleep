import type { PoolClient } from "pg";
import { AppError, DatabaseError } from "../errors.js";

/** patient_login_code + patient_refresh_token (migration 082, ADR-031). Hashes only, never raw secrets. */

function wrap(op: string, err: unknown): never {
  if (err instanceof AppError) throw err;
  throw new DatabaseError(op, err);
}

/** The single live patient behind this email, or null. Several holders (a shared family inbox) → null: a code could reach the wrong person. */
export async function findSoleLoginPatientIdByEmail(client: PoolClient, email: string): Promise<string | null> {
  try {
    const r = await client.query<{ id: string }>(
      `SELECT p.id FROM patient p JOIN identities i ON i.id = p.identity_id
       WHERE lower(i.email) = lower($1) AND p.deleted_at IS NULL LIMIT 2`,
      [email]
    );
    return r.rows.length === 1 ? r.rows[0]!.id : null;
  } catch (err) {
    return wrap("findSoleLoginPatientIdByEmail", err);
  }
}

export interface LoginCodeRow {
  id: string;
  patient_id: string;
  code_hash: string;
  attempts: number;
}

/** One live code per patient: a new request kills the earlier ones. */
export async function replaceLoginCode(client: PoolClient, patientId: string, codeHash: string, expiresAt: Date): Promise<void> {
  try {
    await client.query(`UPDATE patient_login_code SET used_at = now() WHERE patient_id = $1 AND used_at IS NULL`, [patientId]);
    await client.query(`INSERT INTO patient_login_code (patient_id, code_hash, expires_at) VALUES ($1, $2, $3)`, [patientId, codeHash, expiresAt]);
  } catch (err) {
    wrap("replaceLoginCode", err);
  }
}

/** The live code for the patient behind this email (unused, unexpired), locked for the verify step. */
export async function lockLiveLoginCodeByEmail(client: PoolClient, email: string): Promise<LoginCodeRow | null> {
  try {
    const patientId = await findSoleLoginPatientIdByEmail(client, email);
    if (!patientId) return null;
    const r = await client.query<LoginCodeRow>(
      `SELECT id, patient_id, code_hash, attempts FROM patient_login_code
       WHERE patient_id = $1 AND used_at IS NULL AND expires_at > now()
       ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
      [patientId]
    );
    return r.rows[0] ?? null;
  } catch (err) {
    return wrap("lockLiveLoginCodeByEmail", err);
  }
}

export async function bumpLoginCodeAttempts(client: PoolClient, id: string, kill: boolean): Promise<void> {
  try {
    await client.query(`UPDATE patient_login_code SET attempts = attempts + 1, used_at = CASE WHEN $2 THEN now() ELSE used_at END WHERE id = $1`, [id, kill]);
  } catch (err) {
    wrap("bumpLoginCodeAttempts", err);
  }
}

export async function markLoginCodeUsed(client: PoolClient, id: string): Promise<void> {
  try {
    await client.query(`UPDATE patient_login_code SET used_at = now() WHERE id = $1`, [id]);
  } catch (err) {
    wrap("markLoginCodeUsed", err);
  }
}

export async function insertPatientRefreshToken(client: PoolClient, patientId: string, tokenHash: string, expiresAt: Date): Promise<string> {
  try {
    const r = await client.query<{ id: string }>(
      `INSERT INTO patient_refresh_token (patient_id, token_hash, expires_at) VALUES ($1, $2, $3) RETURNING id`,
      [patientId, tokenHash, expiresAt]
    );
    return r.rows[0]!.id;
  } catch (err) {
    return wrap("insertPatientRefreshToken", err);
  }
}

export interface PatientRefreshRow {
  id: string;
  patient_id: string;
  expired: boolean;
  revoked: boolean;
}

export async function lockPatientRefreshToken(client: PoolClient, tokenHash: string): Promise<PatientRefreshRow | null> {
  try {
    const r = await client.query<PatientRefreshRow>(
      `SELECT id, patient_id, expires_at <= now() AS expired, revoked_at IS NOT NULL AS revoked
       FROM patient_refresh_token WHERE token_hash = $1 FOR UPDATE`,
      [tokenHash]
    );
    return r.rows[0] ?? null;
  } catch (err) {
    return wrap("lockPatientRefreshToken", err);
  }
}

export async function revokePatientRefreshToken(client: PoolClient, id: string): Promise<void> {
  try {
    await client.query(`UPDATE patient_refresh_token SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL`, [id]);
  } catch (err) {
    wrap("revokePatientRefreshToken", err);
  }
}

export async function revokeAllPatientRefreshTokens(client: PoolClient, patientId: string): Promise<void> {
  try {
    await client.query(`UPDATE patient_refresh_token SET revoked_at = now() WHERE patient_id = $1 AND revoked_at IS NULL`, [patientId]);
  } catch (err) {
    wrap("revokeAllPatientRefreshTokens", err);
  }
}
