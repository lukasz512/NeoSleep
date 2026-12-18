import type { TenantContext } from "../context/TenantContext.js";
import { insertFileAttachment, getFileAttachmentById, deleteFileAttachment, type FileAttachment } from "../db.js";
import { insertAuditLog } from "../db.js";
import { NotFoundError, ValidationError } from "../errors.js";
import { uploadPartnerDocument } from "../services/partnerDocuments.js";
import { requireSleepStudyInScope } from "../queries/sleepStudy.js";
import { notifyPatientEvent } from "../notifications/patientEvents.js";

/**
 * COMMANDS — sleep_study file attachments (PDF results, manual upload).
 *
 * Only PDF is accepted for now — this is the "narazie ręcznie" first cut
 * (2026-09-02); a richer flow (device/lab webhook writing directly into
 * sleep_study.raw_results, multiple file types) is future work, not this.
 */

const MAX_FILENAME_LENGTH = 200;

export interface UploadSleepStudyAttachmentInput {
  sleepStudyId: string;
  filename: string;
  mimeType: string;
  bytes: Buffer;
}

export async function UploadSleepStudyAttachmentCommand(
  ctx: TenantContext,
  input: UploadSleepStudyAttachmentInput
): Promise<FileAttachment> {
  if (input.mimeType !== "application/pdf") {
    throw new ValidationError("Only PDF files are supported for sleep study attachments");
  }
  if (!input.bytes?.byteLength) {
    throw new ValidationError("Uploaded file is empty");
  }
  // CORE-104: the study (and so its patient) must be within the caller's reach.
  const study = await requireSleepStudyInScope(ctx, input.sleepStudyId);

  const safeFilename = (input.filename || "results.pdf").trim().slice(0, MAX_FILENAME_LENGTH);
  const path = `sleep-study/${input.sleepStudyId}/${Date.now()}-${safeFilename}`;

  // uploadPartnerDocument throws PartnerServiceError itself, so a storage
  // failure reaches the frontend with its real cause rather than being
  // rewrapped by withTenant as "Database error: withTenant".
  const uploaded = await uploadPartnerDocument(path, input.bytes, input.mimeType);

  const attachment = await insertFileAttachment(ctx.client, {
    entity_type: "sleep_study",
    entity_id: input.sleepStudyId,
    url: uploaded.path,
    storage_provider: "supabase",
    bucket: uploaded.bucket,
    path: uploaded.path,
    filename: safeFilename,
    mime_type: input.mimeType,
    size_bytes: input.bytes.byteLength,
    is_public: false,
    uploaded_by: ctx.user.id,
    metadata: {},
  });

  await insertAuditLog(ctx.client, {
    user_id: ctx.user.id,
    action: "create",
    entity_type: "FileAttachment",
    entity_id: attachment.id,
    entity_after: { for_entity_type: "sleep_study", for_entity_id: input.sleepStudyId, filename: safeFilename },
    request_id: ctx.requestId,
  });

  await notifyPatientEvent(ctx, "patient_document_added", { patientId: study.patient_id, entityId: input.sleepStudyId });

  return attachment;
}

export async function DeleteSleepStudyAttachmentCommand(
  ctx: TenantContext,
  sleepStudyId: string,
  attachmentId: string
): Promise<void> {
  await requireSleepStudyInScope(ctx, sleepStudyId);
  const attachment = await getFileAttachmentById(ctx.client, attachmentId);
  if (!attachment || attachment.entity_type !== "sleep_study" || attachment.entity_id !== sleepStudyId) {
    throw new NotFoundError("Attachment", attachmentId);
  }

  await deleteFileAttachment(ctx.client, attachmentId);

  await insertAuditLog(ctx.client, {
    user_id: ctx.user.id,
    action: "delete",
    entity_type: "FileAttachment",
    entity_id: attachmentId,
    entity_before: { for_entity_type: "sleep_study", for_entity_id: sleepStudyId, filename: attachment.filename },
    request_id: ctx.requestId,
  });
}
