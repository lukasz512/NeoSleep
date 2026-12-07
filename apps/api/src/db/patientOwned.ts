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
