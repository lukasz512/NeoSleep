import type { PoolClient } from "pg";
import { DatabaseError } from "../errors.js";

/**
 * document_inbox (migration 079, CORE-484): a file dropped on the global search, waiting in the
 * private bucket for a person to approve an action, or for expires_at (7 days) to delete it.
 */

export type DocumentInboxStatus = "pending" | "uploaded" | "attached" | "dismissed";

export interface DocumentInbox {
  id: string;
  status: DocumentInboxStatus;
  filename: string;
  mime_type: string;
  size_bytes: number;
  bucket: string;
  path: string;
  uploaded_by: string;
  patient_id: string | null;
  file_attachment_id: string | null;
  expires_at: Date;
  created_at: Date;
}

const COLS = "id, status, filename, mime_type, size_bytes, bucket, path, uploaded_by, patient_id, file_attachment_id, expires_at, created_at";

export interface InsertDocumentInboxInput {
  id: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  bucket: string;
  path: string;
  uploaded_by: string;
}

export async function insertDocumentInbox(client: PoolClient, input: InsertDocumentInboxInput): Promise<DocumentInbox> {
  try {
    const r = await client.query<DocumentInbox>(
      `INSERT INTO document_inbox (id, filename, mime_type, size_bytes, bucket, path, uploaded_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING ${COLS}`,
      [input.id, input.filename, input.mime_type, input.size_bytes, input.bucket, input.path, input.uploaded_by]
    );
    return r.rows[0]!;
  } catch (err) {
    throw new DatabaseError("insertDocumentInbox", err);
  }
}

/** `lock` takes a row lock for the transaction, so attach and dismiss cannot interleave. */
export async function getDocumentInboxById(client: PoolClient, id: string, lock = false): Promise<DocumentInbox | null> {
  try {
    const r = await client.query<DocumentInbox>(`SELECT ${COLS} FROM document_inbox WHERE id = $1${lock ? " FOR UPDATE" : ""}`, [id]);
    return r.rows[0] ?? null;
  } catch (err) {
    throw new DatabaseError("getDocumentInboxById", err);
  }
}

/** The caller's own waiting files (uploaded, not yet resolved), soonest to expire first. */
export async function listWaitingDocumentInbox(client: PoolClient, userId: string): Promise<DocumentInbox[]> {
  try {
    const r = await client.query<DocumentInbox>(
      `SELECT ${COLS} FROM document_inbox
       WHERE uploaded_by = $1 AND status = 'uploaded' AND expires_at > now()
       ORDER BY expires_at ASC`,
      [userId]
    );
    return r.rows;
  } catch (err) {
    throw new DatabaseError("listWaitingDocumentInbox", err);
  }
}

export async function countOpenDocumentInbox(client: PoolClient, userId: string): Promise<number> {
  try {
    const r = await client.query<{ n: string }>(
      `SELECT count(*) AS n FROM document_inbox WHERE uploaded_by = $1 AND status IN ('pending','uploaded')`,
      [userId]
    );
    return Number(r.rows[0]?.n ?? 0);
  } catch (err) {
    throw new DatabaseError("countOpenDocumentInbox", err);
  }
}

export async function markDocumentInboxUploaded(client: PoolClient, id: string): Promise<void> {
  try {
    await client.query(`UPDATE document_inbox SET status = 'uploaded' WHERE id = $1 AND status = 'pending'`, [id]);
  } catch (err) {
    throw new DatabaseError("markDocumentInboxUploaded", err);
  }
}

export async function markDocumentInboxAttached(
  client: PoolClient,
  id: string,
  patientId: string,
  fileAttachmentId: string,
  userId: string
): Promise<void> {
  try {
    await client.query(
      `UPDATE document_inbox
          SET status = 'attached', patient_id = $2, file_attachment_id = $3, resolved_by = $4, resolved_at = now()
        WHERE id = $1`,
      [id, patientId, fileAttachmentId, userId]
    );
  } catch (err) {
    throw new DatabaseError("markDocumentInboxAttached", err);
  }
}

export async function deleteDocumentInbox(client: PoolClient, id: string): Promise<void> {
  try {
    await client.query(`DELETE FROM document_inbox WHERE id = $1`, [id]);
  } catch (err) {
    throw new DatabaseError("deleteDocumentInbox", err);
  }
}

/** Files nobody approved before expires_at. Attached rows are history and stay (their object is now the patient's attachment). */
export async function listExpiredDocumentInbox(client: PoolClient, now: Date): Promise<DocumentInbox[]> {
  try {
    const r = await client.query<DocumentInbox>(
      `SELECT ${COLS} FROM document_inbox WHERE status IN ('pending','uploaded') AND expires_at <= $1 ORDER BY expires_at ASC LIMIT 500`,
      [now]
    );
    return r.rows;
  } catch (err) {
    throw new DatabaseError("listExpiredDocumentInbox", err);
  }
}
