import type { TenantContext } from "../context/TenantContext.js";
import { listWaitingDocumentInbox } from "../db.js";
import { requireOwnDocumentInbox } from "../commands/documentInbox.js";
import { GetPatientListQuery } from "./patient.js";
import { hasClearLeader, nameTokensFromFilename, rankCandidates } from "./documentInboxMatch.js";

/** QUERIES — document inbox (CORE-484). Proposals come from the FILE NAME and the patient list only. */

const CANDIDATES_PER_TOKEN = 5;
const MAX_CANDIDATES = 5;

export interface WaitingDocumentDto {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  expiresAt: string;
}

export async function GetWaitingDocumentsQuery(ctx: TenantContext): Promise<WaitingDocumentDto[]> {
  const rows = await listWaitingDocumentInbox(ctx.client, ctx.user.id);
  return rows.map((r) => ({
    id: r.id,
    filename: r.filename,
    mimeType: r.mime_type,
    sizeBytes: r.size_bytes,
    expiresAt: r.expires_at.toISOString(),
  }));
}

export interface PatientCandidateDto {
  id: string;
  label: string;
  hits: number;
}

export interface DocumentProposalsDto {
  documentId: string;
  filename: string;
  /** Patients the file name points to, best first. Always chosen by a person, never automatically. */
  candidates: PatientCandidateDto[];
  /** The one candidate that clearly leads (two or more name words, nobody ties), else null. */
  leaderId: string | null;
  /** What the "create patient" proposal pre-fills; empty when the file name holds no name. */
  suggestedName: string;
}

export async function GetDocumentProposalsQuery(ctx: TenantContext, id: string): Promise<DocumentProposalsDto> {
  const row = await requireOwnDocumentInbox(ctx, id);
  const tokens = nameTokensFromFilename(row.filename);

  const hitsByToken = new Map<string, string[]>();
  const labels = new Map<string, string>();
  // Sequential: one pg client can't run queries concurrently. The list query applies the
  // caller's own scope, so a candidate is always a patient this user may see.
  for (const token of tokens) {
    const page = await GetPatientListQuery(ctx, { search: token, page: 1, limit: CANDIDATES_PER_TOKEN });
    hitsByToken.set(token, page.items.map((p) => p.id));
    for (const p of page.items) labels.set(p.id, p.name);
  }

  const ranked = rankCandidates(hitsByToken);
  return {
    documentId: row.id,
    filename: row.filename,
    candidates: ranked.slice(0, MAX_CANDIDATES).map((c) => ({ id: c.id, label: labels.get(c.id) ?? "", hits: c.hits })),
    leaderId: hasClearLeader(ranked) ? ranked[0]!.id : null,
    suggestedName: tokens.join(" "),
  };
}
