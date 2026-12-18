import { randomUUID } from "node:crypto";
import type { TenantContext } from "../context/TenantContext.js";
import {
  insertAuditLog,
  insertFileAttachment,
  insertDocumentInbox,
  getDocumentInboxById,
  countOpenDocumentInbox,
  markDocumentInboxUploaded,
  markDocumentInboxAttached,
  deleteDocumentInbox,
  type DocumentInbox,
} from "../db.js";
import { ConflictError, NotFoundError, ValidationError } from "../errors.js";
import { requirePatientInScope } from "../queries/entityAccess.js";
import { inboxFileRejection, MAX_INBOX_FILE_BYTES } from "../queries/documentInboxMatch.js";
import { createPartnerDocumentUploadUrl, deletePartnerDocument, statPartnerDocument, type SignedUpload } from "../services/partnerDocuments.js";
import { SUPABASE_DOCUMENTS_BUCKET } from "../env.js";

/**
 * COMMANDS — document inbox (CORE-484). A file is uploaded straight to the private bucket
 * through a signed URL (the API body limit is 50 kB), waits as a document_inbox row, and only
 * a person's click attaches it to a patient. Audit rows carry ids, never file content.
 */

const MAX_FILENAME_LENGTH = 200;
/** Server-side cap per user; the PWA's own limit is 5 files per drop. */
export const MAX_OPEN_INBOX_FILES = 50;

const EXTENSION_BY_MIME: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/heic": "heic",
};

export interface CreateDocumentInboxInput {
  filename: string;
  mimeType: string;
  sizeBytes: number;
}

export interface CreatedDocumentInbox {
  id: string;
  expiresAt: string;
  upload: SignedUpload;
}

export async function CreateDocumentInboxCommand(ctx: TenantContext, input: CreateDocumentInboxInput): Promise<CreatedDocumentInbox> {
  const filename = input.filename.trim().slice(0, MAX_FILENAME_LENGTH);
  if (!filename) throw new ValidationError("filename is required");
  const rejection = inboxFileRejection(input.mimeType, input.sizeBytes);
  if (rejection === "type") throw new ValidationError("Only PDF, JPG, PNG and HEIC files are supported");
  if (rejection === "size") throw new ValidationError(`File must be between 1 byte and ${MAX_INBOX_FILE_BYTES / (1024 * 1024)} MB`);
  if ((await countOpenDocumentInbox(ctx.client, ctx.user.id)) >= MAX_OPEN_INBOX_FILES) {
    throw new ConflictError("Too many files are waiting; resolve some first");
  }

  const id = randomUUID();
  // No user text in the object path: the id and a fixed extension only.
  const path = `document-inbox/${ctx.slug}/${id}.${EXTENSION_BY_MIME[input.mimeType]}`;
  const upload = await createPartnerDocumentUploadUrl(path);
  const row = await insertDocumentInbox(ctx.client, {
    id,
    filename,
    mime_type: input.mimeType,
    size_bytes: input.sizeBytes,
    bucket: SUPABASE_DOCUMENTS_BUCKET,
    path,
    uploaded_by: ctx.user.id,
  });
  await insertAuditLog(ctx.client, {
    user_id: ctx.user.id,
    action: "create",
    entity_type: "DocumentInbox",
    entity_id: id,
    request_id: ctx.requestId,
    metadata: { mime_type: input.mimeType, size_bytes: input.sizeBytes },
  });
  return { id, expiresAt: row.expires_at.toISOString(), upload };
}

/** The caller's own row; anyone else's answers 404 (a file's existence is not disclosed). */
export async function requireOwnDocumentInbox(ctx: TenantContext, id: string, lock = false): Promise<DocumentInbox> {
  const row = await getDocumentInboxById(ctx.client, id, lock);
  if (!row || row.uploaded_by !== ctx.user.id) throw new NotFoundError("Document", id);
  return row;
}

export async function ConfirmDocumentInboxUploadCommand(ctx: TenantContext, id: string): Promise<void> {
  const row = await requireOwnDocumentInbox(ctx, id, true);
  if (row.status !== "pending") return;
  // The signed URL enforces neither size nor type, so look at what actually landed in storage.
  const stored = await statPartnerDocument(row.path);
  if (!stored) throw new ConflictError("The file was not uploaded");
  if (stored.size > MAX_INBOX_FILE_BYTES) {
    await deletePartnerDocument(row.path);
    await deleteDocumentInbox(ctx.client, id);
    throw new ValidationError("The uploaded file is too large");
  }
  await markDocumentInboxUploaded(ctx.client, id);
}

export interface AttachDocumentInboxResult {
  documentId: string;
  patientId: string;
}

export async function AttachDocumentInboxCommand(ctx: TenantContext, id: string, patientId: string): Promise<AttachDocumentInboxResult> {
  const row = await requireOwnDocumentInbox(ctx, id, true);
  if (row.status !== "uploaded") throw new ConflictError("This file is not waiting for a decision");
  if (row.expires_at.getTime() <= Date.now()) throw new ConflictError("This file has expired");
  // The patient must be within the caller's reach (CORE-104): another doctor's patient answers 404.
  await requirePatientInScope(ctx, patientId);

  const attachment = await insertFileAttachment(ctx.client, {
    entity_type: "patient",
    entity_id: patientId,
    url: row.path,
    storage_provider: "supabase",
    bucket: row.bucket,
    path: row.path,
    filename: row.filename,
    mime_type: row.mime_type,
    size_bytes: row.size_bytes,
    is_public: false,
    uploaded_by: ctx.user.id,
    metadata: { source: "document_inbox", document_inbox_id: row.id },
  });
  await markDocumentInboxAttached(ctx.client, id, patientId, attachment.id, ctx.user.id);
  await insertAuditLog(ctx.client, {
    user_id: ctx.user.id,
    action: "update",
    entity_type: "Patient",
    entity_id: patientId,
    request_id: ctx.requestId,
    metadata: { event: "document_inbox_attach", document_inbox_id: row.id, file_attachment_id: attachment.id },
  });
  return { documentId: attachment.id, patientId };
}

/** Dismiss: the object and the row are deleted. An attached file is the patient's now and stays. */
export async function DismissDocumentInboxCommand(ctx: TenantContext, id: string): Promise<void> {
  const row = await requireOwnDocumentInbox(ctx, id, true);
  if (row.status === "attached") throw new ConflictError("This file is already attached to a patient");
  // A storage failure propagates and keeps the row, so a retry (or the nightly purge) still finds the object.
  await deletePartnerDocument(row.path);
  await deleteDocumentInbox(ctx.client, id);
  await insertAuditLog(ctx.client, {
    user_id: ctx.user.id,
    action: "delete",
    entity_type: "DocumentInbox",
    entity_id: id,
    request_id: ctx.requestId,
    metadata: { reason: "dismissed" },
  });
}
