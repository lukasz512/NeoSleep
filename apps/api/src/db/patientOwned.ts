import type { PoolClient } from "pg";

/** Owner-scoped reads for the patient app (ADR-030). Every query takes the patient id from the
 *  verified token (PatientContext), never from the URL, and filters on it. */

export interface PatientConsentRow {
  id: string;
  purpose: string;
  legal_basis: string;
  granted_at: string;
  withdrawn_at: string | null;
}

const CONSENT_COLS = "id, purpose, legal_basis, granted_at, withdrawn_at";

export async function listPatientConsents(client: PoolClient, patientId: string): Promise<PatientConsentRow[]> {
  const r = await client.query<PatientConsentRow>(
    `SELECT ${CONSENT_COLS} FROM consent WHERE entity_type = 'patient' AND entity_id = $1 ORDER BY granted_at DESC`,
    [patientId],
  );
  return r.rows;
}

export async function getPatientConsent(client: PoolClient, patientId: string, id: string): Promise<PatientConsentRow | null> {
  const r = await client.query<PatientConsentRow>(
    `SELECT ${CONSENT_COLS} FROM consent WHERE entity_type = 'patient' AND entity_id = $1 AND id = $2`,
    [patientId, id],
  );
  return r.rows[0] ?? null;
}

export interface PatientDocumentRow {
  id: string;
  filename: string;
  mime_type: string | null;
  size_bytes: number | null;
  created_at: string;
}

const DOC_COLS = "id, filename, mime_type, size_bytes, created_at";

export async function listPatientDocuments(client: PoolClient, patientId: string): Promise<PatientDocumentRow[]> {
  const r = await client.query<PatientDocumentRow>(
    `SELECT ${DOC_COLS} FROM file_attachment WHERE entity_type = 'patient' AND entity_id = $1 ORDER BY created_at DESC`,
    [patientId],
  );
  return r.rows;
}

export async function getPatientDocument(client: PoolClient, patientId: string, id: string): Promise<PatientDocumentRow | null> {
  const r = await client.query<PatientDocumentRow>(
    `SELECT ${DOC_COLS} FROM file_attachment WHERE entity_type = 'patient' AND entity_id = $1 AND id = $2`,
    [patientId, id],
  );
  return r.rows[0] ?? null;
}

export interface PatientStudyRow {
  id: string;
  study_date: string | null;
  status: string;
  study_type: string | null;
}

const STUDY_COLS = "id, study_date, status, study_type";

export async function listPatientStudies(client: PoolClient, patientId: string): Promise<PatientStudyRow[]> {
  const r = await client.query<PatientStudyRow>(
    `SELECT ${STUDY_COLS} FROM sleep_study WHERE patient_id = $1 ORDER BY study_date DESC NULLS LAST`,
    [patientId],
  );
  return r.rows;
}

export async function getPatientStudy(client: PoolClient, patientId: string, id: string): Promise<PatientStudyRow | null> {
  const r = await client.query<PatientStudyRow>(
    `SELECT ${STUDY_COLS} FROM sleep_study WHERE patient_id = $1 AND id = $2`,
    [patientId, id],
  );
  return r.rows[0] ?? null;
}

export interface PatientNotificationRow {
  id: string;
  type: string;
  title: string;
  body: string | null;
  action_url: string | null;
  read_at: string | null;
  created_at: string;
}

const NOTICE_COLS = "n.id, n.type, n.title, n.body, n.action_url, n.read_at, n.created_at";

/** The patient's inbox. Notices are keyed by identity, so the patient id from the token is resolved to its identity in the query. */
export async function listPatientNotifications(client: PoolClient, patientId: string): Promise<PatientNotificationRow[]> {
  const r = await client.query<PatientNotificationRow>(
    `SELECT ${NOTICE_COLS} FROM notification n JOIN patient p ON p.identity_id = n.identity_id
      WHERE p.id = $1 ORDER BY n.created_at DESC LIMIT 100`,
    [patientId],
  );
  return r.rows;
}

/** Marks one of the patient's own notices read. Null when the id is not theirs (or does not exist). */
export async function markPatientNotificationRead(client: PoolClient, patientId: string, id: string): Promise<PatientNotificationRow | null> {
  const r = await client.query<PatientNotificationRow>(
    `UPDATE notification n SET read_at = COALESCE(n.read_at, now())
       FROM patient p WHERE p.id = $1 AND p.identity_id = n.identity_id AND n.id = $2
     RETURNING ${NOTICE_COLS}`,
    [patientId, id],
  );
  return r.rows[0] ?? null;
}
