import type { PoolClient } from "pg";
import { buildPatientChecklist, isPatientCompletable } from "../queries/patientChecklist.js";
import { insertQuestionnaireRequest, cancelPendingQuestionnaireRequests } from "../db/questionnaireRequest.js";
import { QUESTIONNAIRE_LINK_TTL_MS } from "../commands/questionnaireRequest.js";
import { insertAuditLog } from "../db.js";
import { generateToken } from "../utils/generateToken.js";
import { hashToken } from "../utils/hashToken.js";
import { ValidationError } from "../errors.js";

/** NEO-347: the patient's own to-do list. Reuses the clinic's checklist, so "pending" means exactly what the doctor sees. */
export interface PatientTask {
  key: string;
  label: string;
  kind: "consent" | "form";
}

/** What the patient can still complete on the phone: consents and the forms they answer themselves. */
export async function listPatientTasks(client: PoolClient, patientId: string): Promise<PatientTask[]> {
  const checklist = await buildPatientChecklist(client, patientId);
  return checklist.items
    .filter((i) => isPatientCompletable(i.key, i.fillMode) && (i.status === "missing" || i.status === "pending_patient"))
    .map((i) => ({ key: i.key, label: i.label, kind: i.fillMode === "consent" ? ("consent" as const) : ("form" as const) }));
}

/**
 * Opens the same single-use link the clinic's QR carries (same text, same signature, same PDF), but issued to the
 * signed-in patient. `keys` narrows it to chosen tasks; none = everything still open. The token goes to the caller once.
 */
export async function startPatientTasks(client: PoolClient, patientId: string, keys: string[] | null): Promise<{ token: string }> {
  const open = await listPatientTasks(client, patientId);
  const items = keys ? open.filter((t) => keys.includes(t.key)).map((t) => t.key) : open.map((t) => t.key);
  if (items.length === 0) throw new ValidationError("Nothing left to complete");
  await cancelPendingQuestionnaireRequests(client, patientId);
  const token = generateToken();
  const request = await insertQuestionnaireRequest(client, {
    patient_id: patientId,
    items,
    token_hash: hashToken(token),
    expires_at: new Date(Date.now() + QUESTIONNAIRE_LINK_TTL_MS),
    created_by: null,
  });
  await insertAuditLog(client, {
    user_id: null,
    action: "create",
    entity_type: "QuestionnaireRequest",
    entity_id: request.id,
    entity_after: { patient_id: patientId, items, source: "patient_app" },
    request_id: null,
  });
  return { token };
}
